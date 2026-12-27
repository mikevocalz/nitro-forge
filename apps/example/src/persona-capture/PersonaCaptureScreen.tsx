import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
import { File } from 'expo-file-system';
import { createStore, useStore } from 'zustand';
import { Image, ScrollView, Text, TextInput, View } from '@nitro-forge/studio-workspace/ui';
import {
  buildTransferManifest, fileUri, personaRequest, receiverOrigin, uploadCaptureBundle,
  type Appearance, type CaptureSampleRef,
} from './transfer';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import {
  Canvas,
  useCanvasRef,
  type NativeCanvas,
  type RNCanvasContext,
} from 'react-native-webgpu';
import {
  Camera,
  isScannedFace,
  useCameraDevices,
  useCameraPermission,
  useFrameOutput,
  useObjectOutput,
  usePhotoOutput,
} from 'react-native-vision-camera';
import { runOnJS } from 'react-native-worklets';
import { Accelerometer } from 'expo-sensors';
import { Button as TronButton } from '@nyc-tron/ui/components/Button';
import { SliderField } from '@nyc-tron/ui/components/shell/SliderField';
import { PersonaCapture } from '@nitro-forge/persona-native/capture';
import { poseMatches, CAPTURE_SOURCE, CAPTURE_STEPS, CAPTURE_STEP_IDS, CAPTURE_STEP_SKIPPABLE } from './steps';
import {
  lumaStats,
  qualityForCapture,
  type FaceDetection,
  type LumaStats,
} from './quality';
import {
  deviceStablePassed,
  type AccelSample,
} from './device-stability';

/**
 * Phone-hosted guided persona capture.
 *
 * Pipeline per frame (inside the VisionCamera frame-processor worklet):
 *   Frame -> getNativeBuffer() -> RNWebGPU.createVideoFrameFromNativeBuffer
 *   -> GPUDevice.importExternalTexture -> WGSL render pass -> WebGPU canvas
 *   preview. Orientation/mirroring stay as frame metadata and are applied as
 *   UV transforms in the shader — buffers are never physically rotated.
 * Every Nth frame also reads the Y plane (pixelFormat 'yuv' keeps it
 * CPU-accessible) for luma statistics -> quality gates -> runOnJS on pass.
 *
 * An accepted frame triggers a real capturePhotoToFile whose file path is the
 * opaque sample handle handed to the native PersonaCapture (Nitro v1)
 * CaptureSession. The user confirms transfer before generation begins.
 */
const PREVIEW_SHADER = /* wgsl */ `
struct Uniforms {
  scale: vec2f,   // cover-fit scale
  rot: f32,       // quarter turns: 0,1,2,3
  mirror: f32,    // 1.0 flips horizontally
};
@group(0) @binding(0) var tex: texture_external;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> u: Uniforms;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex fn vs(@builtin(vertex_index) i: u32) -> VsOut {
  var p = array<vec2f, 3>(vec2f(-1,-1), vec2f(3,-1), vec2f(-1,3));
  var uv = vec2f((p[i].x + 1) * 0.5, (1 - p[i].y) * 0.5);
  // Rotate around center by u.rot quarter turns (counter-clockwise in uv space).
  var r = u32(u.rot + 0.5);
  var c = uv - vec2f(0.5);
  var cr = cos(1.5707963 * f32(r));
  var sr = sin(1.5707963 * f32(r));
  uv = vec2f(c.x * cr - c.y * sr, c.x * sr + c.y * cr) + vec2f(0.5);
  if (u.mirror > 0.5) { uv.x = 1 - uv.x; }
  // Cover-fit: scale uv around center.
  uv = (uv - vec2f(0.5)) * u.scale + vec2f(0.5);
  var out: VsOut;
  out.pos = vec4f(p[i], 0, 1);
  out.uv = uv;
  return out;
}

@fragment fn fs(in: VsOut) -> @location(0) vec4f {
  return textureSampleBaseClampToEdge(tex, samp, in.uv);
}
`;

const LUMA_EVERY_N_FRAMES = 6;

type PipelineState = {
  pipeline: GPURenderPipeline;
  sampler: GPUSampler;
  uniformBuffer: GPUBuffer;
  context: RNCanvasContext;
  canvasWidth: number;
  canvasHeight: number;

} | null;

const origin = receiverOrigin(process.env.EXPO_PUBLIC_PERSONA_ORIGIN);

function removePhoto(filePath: string) {
  try {
    const file = new File(fileUri(filePath));
    if (file.exists) file.delete();
  } catch {
    // Camera files are temporary. A concurrent OS cache eviction is harmless.
  }
}

function createScreen() {
  return createStore(() => ({
    device: null as GPUDevice | null,
    pipelineState: null as PipelineState,
    stage: 'prepare', completed: 0, notice: null as string | null,
    capturing: false, review: null as Appearance | null,
    token: '', id: '', waiting: false, previewReady: false, retry: 0,
  }));
}

export function PersonaCaptureScreen() {
  const { hasPermission, requestPermission } = useCameraPermission();
  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  const canvasRef = useCanvasRef();
  const store = useMemo(createScreen, []);
  const { device, pipelineState, stage, completed, notice, capturing, review,
    token, id, waiting, previewReady, retry } = useStore(store);
  const patch = store.setState;
  const setReview = useCallback((review: Appearance | null) => patch({ review }), [patch]);
  const setNotice = useCallback((notice: string | null) => patch({ notice }), [patch]);
  const photos = useRef<CaptureSampleRef[]>([]);
  const operation = useRef<AbortController | null>(null);
  const earliest = useRef(0);
  const manual = useRef(false);
  const captureRef = useRef<PersonaCapture | null>(null);
  const epochRef = useRef(0);
  const busyRef = useRef(false);
  const frameCounter = useRef({ n: 0 });
  const faceRef = useRef<FaceDetection | null>(null);
  const accelRef = useRef<AccelSample[]>([]);

  const devices = useCameraDevices();
  const cameraDevice = useMemo(
    () => devices.find((d) => d.position === 'front') ?? devices[0],
    [devices],
  );

  const photoOutput = usePhotoOutput({
    targetResolution: { width: 1280, height: 720 },
    qualityPrioritization: 'quality',
  });

  // Accelerometer window for the device-stability gate. Only subscribed
  // when the sensor exists; absence omits the gate rather than failing it.
  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    try {
      Accelerometer.setUpdateInterval(100);
      sub = Accelerometer.addListener(({ x, y, z }) => {
        const samples = accelRef.current;
        samples.push({ x, y, z, at: Date.now() });
        if (samples.length > 30) samples.splice(0, samples.length - 30);
      });
    } catch {
      sub = null;
    }
    return () => sub?.remove();
  }, []);

  // Platform-native face detection (bounding box + yaw/roll). Runs on the
  // JS thread; the latest snapshot is read by the quality gate on pass.
  const objectOutput = useObjectOutput({
    types: ['face'],
    onObjectsScanned: (objects) => {
      const faces = objects.filter(isScannedFace);
      const primary = faces[0];
      faceRef.current = {
        faceCount: faces.length,
        box: primary
          ? {
              x: primary.boundingBox.x,
              y: primary.boundingBox.y,
              width: primary.boundingBox.width,
              height: primary.boundingBox.height,
            }
          : null,
        yawDeg: primary?.hasYawAngle ? primary.yawAngle : null,
        rollDeg: primary?.hasRollAngle ? primary.rollAngle : null,
        at: Date.now(),
      };
    },
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (!adapter) throw new Error('no WebGPU adapter');
        const dev = await adapter.requestDevice();
        if (cancelled) return;
        patch({ device: dev });
      } catch (e) {
        setNotice(`WebGPU unavailable: ${String(e)}`);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hasPermission || !cameraDevice || !device || pipelineState) return;
    const context = canvasRef.current?.getContext('webgpu');
    if (!context) return;
    const canvas = context.canvas as unknown as NativeCanvas;
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * PixelRatio.get()));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * PixelRatio.get()));
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'premultiplied' });
    const module = device.createShaderModule({ code: PREVIEW_SHADER });
    const pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format }] },
      primitive: { topology: 'triangle-list' },
    });
    const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    const uniformBuffer = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    patch({ pipelineState: {
      pipeline, sampler, uniformBuffer, context,
      canvasWidth: canvas.width, canvasHeight: canvas.height,
    } });
  }, [hasPermission, cameraDevice, device, canvasRef, pipelineState, patch]);

  useEffect(() => {
    if (!hasPermission || captureRef.current) return;
    try {
      const capture = new PersonaCapture(
        [...CAPTURE_STEP_IDS],
        [...CAPTURE_STEP_SKIPPABLE],
        CAPTURE_SOURCE,
      );
      epochRef.current = capture.start(true);
      captureRef.current = capture;
      earliest.current = Date.now() + 1500;
      patch({ stage: capture.stage(), completed: 0, id: '', token: '', waiting: false, previewReady: false });
      return () => {
        operation.current?.abort();
        operation.current = null;
        captureRef.current = null;
        capture.cancel();
        photos.current.splice(0).forEach(sample => removePhoto(sample.filePath));
      };
    } catch (e) {
      setNotice(`Capture init failed: ${String(e)}`);
    }
  }, [hasPermission, patch, setNotice]);

  /** JS-side handler invoked from the frame worklet with luma stats. */
  const onLumaStats = useCallback(
    async (mean: number, darkRatio: number, samples: number) => {
      const capture = captureRef.current;
      if (!capture || busyRef.current) return;
      if (capture.stage() !== 'capture' || completed !== store.getState().completed) return;
      const step = CAPTURE_STEPS[completed];
      const face = faceRef.current;
      if (!step || Date.now() < earliest.current) return;
      if (!face) {
        setNotice('Waiting for face detection.');
        return;
      }
      const stats: LumaStats = { mean, darkRatio, samples };
      const verdict = qualityForCapture(stats, face, Date.now());
      const pose = poseMatches(step.id, face.yawDeg);
      const index = verdict.gateNames.indexOf('head_pose');
      if (index >= 0) {
        verdict.gateNames.splice(index, 1);
        verdict.gatePassed.splice(index, 1);
      }
      if (pose !== null) {
        verdict.gateNames.push('head_pose');
        verdict.gatePassed.push(pose && (face.rollDeg === null || Math.abs(face.rollDeg) <= 20));
      }
      // Device-stability gate: only evaluated when the accelerometer is
      // actually streaming; a missing sensor omits the gate (unmeasured).
      if (accelRef.current.length > 0) {
        verdict.gateNames.push('device_pose');
        verdict.gatePassed.push(deviceStablePassed(accelRef.current, Date.now()));
      }
      const failed = verdict.gatePassed.indexOf(false);
      if (failed >= 0) {
        setNotice('Adjust ' + verdict.gateNames[failed]?.replace('_', ' ') + ' and hold still.');
        manual.current = false;
        return;
      }
      if ((step.skippable || pose === null) && !manual.current) {
        setNotice('Hold the requested pose and tap Capture.');
        return;
      }
      manual.current = false;
      const epoch = epochRef.current;
      busyRef.current = true;
      patch({ capturing: true });
      try {
        const file = await photoOutput.capturePhotoToFile({}, {});
        if (capture !== captureRef.current || epoch !== epochRef.current) {
          removePhoto(file.filePath);
          return;
        }
        let ok = false;
        try {
          ok = capture.observe(epoch, step.id, file.filePath, verdict.gateNames, verdict.gatePassed);
        } finally {
          if (!ok) removePhoto(file.filePath);
        }
        if (ok) {
          photos.current.push({ stepId: step.id, filePath: file.filePath });
          earliest.current = Date.now() + 1500;
          patch({ completed: completed + 1 });
          setNotice(null);
        } else {
          const rej = capture.hasRejection()
            ? `${capture.rejectionStep()}:${capture.rejectionGate() || 'quality'}`
            : 'rejected';
          setNotice(`Frame rejected (${rej}) — hold the pose`);
        }
        patch({ stage: capture.stage() });
      } catch (e) {
        setNotice(`Capture failed: ${String(e)}`);
      } finally {
        busyRef.current = false;
        patch({ capturing: false });
      }
    },
    [completed, photoOutput, store, patch, setNotice],
  );

  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    targetResolution: { width: 640, height: 480 },
    dropFramesWhileBusy: true,
    onFrame: (frame) => {
      'worklet';
      const state = pipelineState;
      const dev = device;
      try {
        // CPU-side luma metrics on a cadence (state-only, not frame-coupled).
        // The JS side combines these with the latest face detection and only
        // then decides whether a photo should be captured for this step.
        frameCounter.current.n += 1;
        if (frameCounter.current.n % LUMA_EVERY_N_FRAMES === 0 && frame.isPlanar) {
          const planes = frame.getPlanes();
          const y = planes[0];
          if (y && y.isValid) {
            const stats = lumaStats(y.getPixelBuffer(), y.width, y.height, y.bytesPerRow);
            runOnJS(onLumaStats)(stats.mean, stats.darkRatio, stats.samples);
          }
        }
        if (state && dev && frame.hasNativeBuffer) {
          const nativeBuffer = frame.getNativeBuffer();
          try {
            const videoFrame = RNWebGPU.createVideoFrameFromNativeBuffer(nativeBuffer.pointer);
            try {
              let rotIndex = 0;
              if (frame.orientation === 'right') rotIndex = 1;
              else if (frame.orientation === 'down') rotIndex = 2;
              else if (frame.orientation === 'left') rotIndex = 3;
              const externalTex = dev.importExternalTexture({ source: videoFrame });
              const cw = state.canvasWidth;
              const ch = state.canvasHeight;
              const rotated = rotIndex === 1 || rotIndex === 3;
              const dispW = rotated ? videoFrame.height : videoFrame.width;
              const dispH = rotated ? videoFrame.width : videoFrame.height;
              const canvasAR = cw / ch;
              const frameAR = dispW / dispH;
              const sx = frameAR > canvasAR ? canvasAR / frameAR : 1;
              const sy = frameAR > canvasAR ? 1 : frameAR / canvasAR;
              dev.queue.writeBuffer(
                state.uniformBuffer, 0,
                new Float32Array([sx, sy, rotIndex, frame.isMirrored ? 1 : 0]),
              );
              const bindGroup = dev.createBindGroup({
                layout: state.pipeline.getBindGroupLayout(0),
                entries: [
                  { binding: 0, resource: externalTex },
                  { binding: 1, resource: state.sampler },
                  { binding: 2, resource: { buffer: state.uniformBuffer } },
                ],
              });
              const encoder = dev.createCommandEncoder();
              const pass = encoder.beginRenderPass({
                colorAttachments: [{
                  view: state.context.getCurrentTexture().createView(),
                  clearValue: { r: 0, g: 0, b: 0, a: 1 },
                  loadOp: 'clear',
                  storeOp: 'store',
                }],
              });
              pass.setPipeline(state.pipeline);
              pass.setBindGroup(0, bindGroup);
              pass.draw(3);
              pass.end();
              dev.queue.submit([encoder.finish()]);
              state.context.present();
            } finally {
              videoFrame.release();
            }
          } finally {
            nativeBuffer.release();
          }
        }
      } catch {
        // Per-frame failures must never stall the camera pipeline.
      } finally {
        // Frame.dispose exists at runtime (HybridObject) but is not in the
        // generated Frame typings; dispose via the hybrid-object surface.
        (frame as unknown as { dispose(): void }).dispose();
      }
    },
    onFrameDropped: () => {},
  });

  const outputs = useMemo(
    () => [frameOutput, photoOutput, objectOutput],
    [frameOutput, photoOutput, objectOutput],
  );

  const currentStep = CAPTURE_STEPS[Math.min(completed, CAPTURE_STEPS.length - 1)];
  const coverageDone = completed >= CAPTURE_STEPS.length;

  const onSkip = useCallback(() => {
    const capture = captureRef.current;
    if (busyRef.current || !capture || capture.stage() !== 'capture') return;
    const step = CAPTURE_STEPS[completed];
    if (!step?.skippable) return;
    if (capture.skip(epochRef.current, step.id)) {
      manual.current = false;
      earliest.current = Date.now() + 1500;
      patch({ completed: completed + 1, stage: capture.stage(), notice: null });
    }
  }, [completed, patch]);

  // Hydrate review controls whenever the session enters review stage.
  useEffect(() => {
    const capture = captureRef.current;
    if (stage === 'review' && capture && !review) {
      setReview({
        warmth: capture.appearanceWarmth(),
        brightness: capture.appearanceBrightness(),
        touchUp: capture.appearanceTouchUp(),
        backgroundFill: capture.appearanceBackgroundFill(),
      });
    }
    if (stage !== 'review') setReview(null);
  }, [stage, review, setReview]);

  async function run(action: 'generate' | 'save' | 'discard') {
    const capture = captureRef.current;
    if (!capture || operation.current || busyRef.current) return;
    const controller = new AbortController();
    operation.current = controller;
    const { signal } = controller;
    const timeout = setTimeout(() => controller.abort(), 180_000);
    patch({ waiting: true, notice: null });
    try {
      let receipt = id;
      const base = origin + '/personas/';
      if (action === 'discard') {
        if (id && stage !== 'ready') {
          // A save can commit before the phone gets its response.
          // Do not discard a saved identity after such a timeout.
          let saved = false;
          if (stage === 'review') {
            try {
              saved = await personaRequest(base + id, token, signal, 'status') === 'saved';
            } catch (error) {
              if (!(error instanceof Error && error.message === 'Receiver returned HTTP 404')) throw error;
            }
          }
          if (!saved) await personaRequest(base + id, token, signal, 'discard');
        }
        if (signal.aborted) return;
        epochRef.current = capture.start(true);
        photos.current.splice(0).forEach(sample => removePhoto(sample.filePath));
        earliest.current = Date.now() + 1500;
        manual.current = false;
        patch({ completed: 0, stage: capture.stage(), id: '', review: null, previewReady: false });
        return;
      }
      if (action === 'save') {
        if (!review || !previewReady || !id || capture.stage() !== 'review') return;
        await personaRequest(base + id, token, signal, 'save', review);
        if (signal.aborted) return;
        capture.save();
        patch({ stage: capture.stage() });
        return;
      }
      if (!origin || !token || !coverageDone) return;
      if (capture.stage() === 'capture') {
        epochRef.current = capture.generate();
        patch({ stage: capture.stage() });
      }
      if (capture.stage() === 'handoff') {
        const manifest = buildTransferManifest(epochRef.current, photos.current);
        const result = await uploadCaptureBundle(origin + '/capture', manifest, photos.current, token, signal);
        if (signal.aborted) return;
        if (!result.ok || !result.acknowledgement) throw new Error(result.error || 'No receipt.');
        receipt = result.acknowledgement;
        epochRef.current = capture.transferAcknowledged();
        patch({ stage: capture.stage(), id: receipt });
      }
      const job = epochRef.current;
      while (receipt && !signal.aborted && capture.stage() === 'processing') {
        const state = await personaRequest(base + receipt, token, signal, 'status');
        if (signal.aborted) return;
        if (state === 'review') {
          if (!capture.generated(job, receipt, true)) throw new Error('Capture expired.');
          photos.current.splice(0).forEach(sample => removePhoto(sample.filePath));
          patch({ stage: capture.stage() });
          return;
        }
        if (state === 'failed') {
          await personaRequest(base + receipt, token, signal, 'discard');
          if (signal.aborted) return;
          capture.generationFailed(job);
          patch({ stage: capture.stage(), id: '' });
          throw new Error('Generation failed. Retry or recapture in better light.');
        }
        if (state !== 'processing') throw new Error('Unexpected capture state.');
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    } catch (error) {
      if (!signal.aborted) setNotice(String(error));
    } finally {
      clearTimeout(timeout);
      if (operation.current === controller) {
        operation.current = null;
        patch({ waiting: false });
        if (signal.aborted) setNotice('Request timed out. Retry to continue.');
      }
    }
  }

  if (!hasPermission) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>Camera permission is required for persona capture.</Text>
      </View>
    );
  }
  if (!cameraDevice) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>No camera device found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.preview}>
        <Camera
          style={StyleSheet.absoluteFill}
          device={cameraDevice}
          isActive={stage === 'capture' && !coverageDone}
          outputs={outputs}
          constraints={[{ fps: 30 }]}
        />
        <Canvas ref={canvasRef} style={[StyleSheet.absoluteFill, { opacity: pipelineState ? 1 : 0 }]} />
        {id && stage === 'review' ? (
          <Image key={retry} style={[StyleSheet.absoluteFill, styles.root]} resizeMode="contain"
            source={{ uri: origin + '/personas/' + id + '/preview.png', headers: { Authorization: 'Bearer ' + token }, cache: 'reload' }}
            onLoad={() => patch({ previewReady: true })}
            onError={() => setNotice('Could not load preview. Retry before saving.')} />
        ) : null}
      </View>
      <ScrollView style={{ maxHeight: '55%' }} contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled">
        <Text style={styles.stage}>{stage === 'ready' ? 'Connect' : stage}</Text>
        {!coverageDone && currentStep ? (
          <>
            <Text style={styles.prompt}>
              {completed + 1}/{CAPTURE_STEPS.length} — {currentStep.prompt}
            </Text>
            <TronButton title="Capture" onPress={() => { manual.current = true; }} />
            {currentStep.skippable ? (
              <TronButton
                title="Skip this expression"
                variant="secondary"
                unstyled
                style={styles.button}
                labelClassName="text-white font-semibold"
                onPress={onSkip}
              />
            ) : null}
          </>
        ) : null}
        {coverageDone && (stage === 'capture' || stage === 'handoff') ? (
          <>
            <Text style={styles.prompt}>{origin
              ? 'Upload ' + photos.current.length + ' face photos to ' + origin + ' to create your 3D persona?'
              : 'Set EXPO_PUBLIC_PERSONA_ORIGIN to your HTTPS receiver before uploading.'}</Text>
            <TextInput secureTextEntry accessibilityLabel="Receiver token" autoCapitalize="none"
              autoCorrect={false} editable={!waiting} value={token} placeholder="Receiver token"
              placeholderTextColor="#888" style={styles.text}
              onChangeText={value => patch({ token: value.trim() })} />
            <TronButton title={waiting ? 'Uploading…' : 'Upload and generate'}
              disabled={!origin || !token || waiting} onPress={() => void run('generate')} />
          </>
        ) : null}
        {stage === 'processing' ? (
          waiting ? <Text style={styles.hint}>Building your 3D persona…</Text>
            : <TronButton title="Check progress" onPress={() => void run('generate')} />
        ) : null}
        {stage === 'review' && !previewReady && notice ? (
          <TronButton title="Retry preview" onPress={() => patch({ retry: retry + 1, notice: null })} />
        ) : null}
        {stage === 'ready' ? (
          <Text selectable style={styles.prompt}>Saved. Open GaussianExpo with this receiver and persona ID: {id}</Text>
        ) : null}
        {coverageDone && stage !== 'review' && !waiting ? (
          <TronButton title={stage === 'ready' ? 'New capture' : 'Discard and recapture'}
            onPress={() => void run('discard')} />
        ) : null}
        {stage === 'review' && review ? (
          <View style={styles.review}>
            <Text style={styles.prompt}>Review your persona</Text>
            <Text style={styles.hint}>This preview shows the original fit. Appearance settings are saved separately.</Text>
            <SliderField
              unstyled
              label="Warmth"
              value={review.warmth}
              min={0}
              max={1}
              step={0.01}
              onCommit={(v: number) => {
                const next = { ...review, warmth: v };
                setReview(next);
                captureRef.current?.setAppearance(next.warmth, next.brightness, next.touchUp, next.backgroundFill);
              }}
            />
            <SliderField
              unstyled
              label="Brightness"
              value={review.brightness}
              min={0}
              max={1}
              step={0.01}
              onCommit={(v: number) => {
                const next = { ...review, brightness: v };
                setReview(next);
                captureRef.current?.setAppearance(next.warmth, next.brightness, next.touchUp, next.backgroundFill);
              }}
            />
            <TronButton
              title={review.touchUp ? 'Portrait touch-up: on' : 'Portrait touch-up: off'}
              variant="secondary"
              unstyled
              style={styles.button}
              labelClassName="text-white font-semibold"
              onPress={() => {
                const next = { ...review, touchUp: !review.touchUp };
                setReview(next);
                captureRef.current?.setAppearance(next.warmth, next.brightness, next.touchUp, next.backgroundFill);
              }}
            />
            <TronButton
              disabled={!previewReady || waiting}
              title="Save persona"
              variant="primary"
              unstyled
              style={styles.button}
              labelClassName="text-white font-semibold"
              onPress={() => void run('save')}
            />
            <TronButton
              title="Recapture"
              variant="secondary"
              unstyled
              style={styles.button}
              labelClassName="text-white font-semibold"
              onPress={() => void run('discard')}
            />
          </View>
        ) : null}
        {capturing ? <Text style={styles.hint}>Capturing frame…</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  preview: { flex: 1 },
  panel: { padding: 16, gap: 8, backgroundColor: '#111' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  text: { color: '#eee', textAlign: 'center' },
  stage: { color: '#8f8', fontSize: 12, textTransform: 'uppercase' },
  prompt: { color: '#fff', fontSize: 16 },
  hint: { color: '#aaa', fontSize: 12 },
  notice: { color: '#f88', fontSize: 12 },
  button: {
    backgroundColor: '#2a6df4',
    borderRadius: forgeRadius.sm,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '600' },
  review: { gap: 10, marginTop: 8 },
});
