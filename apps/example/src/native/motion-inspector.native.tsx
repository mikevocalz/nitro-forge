import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { AlphaType, ColorType, Skia } from 'react-native-skia';
import { Banner, Button, ScrollView, Select, Text, View } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius, workspaceThemes } from '@nitro-forge/studio-workspace/theme';
import type { MotionDocument, MotionState } from '@nitro-forge/motion';

type Props = {
  document: MotionDocument;
  state: unknown;
  theme: 'dark' | 'light';
  disabled: boolean;
  perform: (work: () => Promise<unknown>) => Promise<unknown>;
};

export function MotionInspector({ document, state, theme, disabled, perform }: Props) {
  const colors = workspaceThemes[theme];
  const comp = state as MotionState | null;
  const [selection, select] = useState<number>();
  const [position, seek] = useState(0);
  const [image, show] = useState('');
  const [error, fail] = useState('');
  const time = Math.min(position, comp?.duration_s ?? 0);
  useEffect(() => {
    if (!comp || disabled) return;
    let current = true;
    show('');
    fail('');
    async function render() {
      if (!comp || comp.width * comp.height > 1920 * 1080)
        throw new Error('Frame preview supports compositions up to two megapixels.');
      const { data } = await document.renderFrame(time);
      if (!current) return;
      if (!data.pixels_b64) throw new Error('No frame pixels were returned.');
      const pixels = Skia.Data.fromBase64(data.pixels_b64);
      const raster = Skia.Image.MakeRaster({
        width: data.width, height: data.height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul,
      }, pixels, data.width * 4);
      if (!raster) throw new Error('Unable to display this frame.');
      try { show('data:image/png;base64,' + raster.encodeToBase64()); }
      finally { raster.dispose(); }
    }
    void render().catch(e => { if (current) fail(String(e)); });
    return () => { current = false; };
  }, [document, comp, time, disabled]);
  if (!comp) return null;
  const layer = comp.layers.find(l => l.id === selection) ?? comp.layers[0];
  const command = (title: string, work: () => Promise<unknown>, blocked = false) =>
    <Button title={title} disabled={disabled || blocked} variant="outline" cornerRadius={forgeRadius.sm}
      onPress={() => void perform(work).catch(() => {})} />;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 12, padding: 14 }}>
      <Text style={{ color: colors.muted }}>In Edit, choose Export render plan → Include Motion to bundle this composition. Save an NFD to reopen it separately.</Text>
      {error ? <Banner tone="danger" title={error} /> : image ?
        <Image accessibilityLabel="Motion preview" source={{ uri: image }} resizeMode="contain"
          style={{ height: 176, width: '100%', backgroundColor: colors.deep }} /> : null}
      <Text style={{ color: colors.text }}>{time.toFixed(2)} s / {comp.duration_s.toFixed(2)} s</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[0, .25, .5, .75, 1].map(f =>
          <Button key={f} title={f * 100 + '%'} variant="ghost" selected={time === f * comp.duration_s}
            disabled={disabled} cornerRadius={forgeRadius.sm} onPress={() => seek(f * comp.duration_s)} />)}
      </View>
      {command('Add ellipse', async () => {
        const result = await document.addShapeLayer({ kind: 'ellipse', x: comp.width / 4, y: comp.height / 4,
          w: comp.width / 2, h: comp.height / 2, fill: [106, 155, 247, 255] }, 'Ellipse');
        select(result.data.layer_id);
      })}
      {layer && <>
        <Select label="Layer" disabled={disabled} value={String(layer.id)}
          options={comp.layers.map(l => ({ label: l.name, value: String(l.id) }))} onValueChange={v => select(Number(v))} />
        {command(layer.visible ? 'Hide layer' : 'Show layer', () => document.updateLayer(layer.id, { visible: !layer.visible }), layer.locked)}
        {command('Fade in', () => document.setPropertyKeys(layer.id, 'opacity', [0, 1].map(value => ({
          value, time: value * comp.duration_s, interpolation: 'linear', in_handle: null, out_handle: null,
        }))), layer.locked || layer.curves.some(c => c.property === 'opacity') || !!layer.expressions?.length)}
        {command('Remove layer', () => document.removeLayer(layer.id), layer.locked)}
      </>}
    </ScrollView>
  );
}
