import { ScrollView, Text, View } from './ui';
import { workspaceScale } from './theme';
import type { Studio } from '@nitro-forge/studio-layout';
import { tokens } from './tokens';

type Data = Record<string, any>;
const record = (value: unknown): Data => value && typeof value === 'object' ? value as Data : {};
const array = (value: unknown): Data[] => Array.isArray(value) ? value : [];
/** "1 slide", "2 slides". */
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const titleCase = (text: string) => text ? text[0]!.toUpperCase() + text.slice(1) : text;
const rgba = (value: unknown, fallback = tokens.color.stageFillFallback as string) => Array.isArray(value) && value.length >= 3
  ? `rgba(${value[0]},${value[1]},${value[2]},${(value[3] ?? 255) / 255})` : fallback;


/** Shared formatted manuscript for the editor preview and the standalone stage. */
export function QuillManuscript({ state }: { state: unknown }) {
  const blocks = array(record(state).blocks);
  return <>{blocks.map((block, index) => {
    const heading = ['h1', 'h2', 'h3'].includes(block.kind);
    const quote = block.kind === 'quote';
    const fontSize = block.kind === 'h1' ? tokens.text.off28 : block.kind === 'h2' ? tokens.text.off22
      : block.kind === 'h3' ? workspaceScale.type.title : tokens.text.off15;
    let content: React.ReactNode;
    if (block.kind === 'table' && block.table?.cols > 0) {
      const cells = array(block.table.cells);
      const rows = Array.from({ length: Math.ceil(cells.length / block.table.cols) }, (_, row) =>
        cells.slice(row * block.table.cols, (row + 1) * block.table.cols)
          .map(cell => array(cell.blocks).map(paragraph => array(paragraph.inlines).map(run => run.text).join('')).join('\n')).join('\t'));
      content = rows.join('\n');
    } else if (block.kind === 'toc' || block.kind === 'bibliography') {
      content = array(block[block.kind]?.entries).map(entry => entry.title ?? entry.text).join('\n');
    } else {
      content = array(block.inlines).map((run, runIndex) => {
        const style = record(run.style);
        const decoration = style.underline && style.strike ? 'underline line-through'
          : style.underline ? 'underline' : style.strike ? 'line-through' : undefined;
        return <Text key={runIndex} style={{ fontWeight: style.bold ? '700' : undefined,
          fontStyle: style.italic ? 'italic' : undefined, textDecorationLine: decoration, color: style.color,
          backgroundColor: style.highlight, fontFamily: style.font_family, fontSize: style.font_size }}>{run.text}</Text>;
      });
    }
    return <Text key={index} selectable accessibilityRole={heading ? 'header' : undefined}
      style={{ color: tokens.color.stagePaperText, fontFamily: workspaceScale.font.serif, fontSize,
        lineHeight: array(block.inlines).some(run => run.style?.font_size) ? undefined : block.kind === 'h1' ? 38 : 25,
        textAlign: block.format?.alignment, fontWeight: heading ? '700' : '400', fontStyle: quote ? 'italic' : 'normal',
        marginBottom: tokens.spacing.off14, borderLeftWidth: quote ? tokens.borderWidth.off3 : 0,
        borderLeftColor: tokens.color.stageQuoteRule, paddingLeft: quote ? tokens.spacing.fixedInset : 0 }}>
      {content}
    </Text>;
  })}</>;
}

/** Read-only projections of the real engine state. Hosts can replace this slot
 * with their native canvas without replacing the workspace or document session. */
export function ForgeDocumentStage({ studioId, state, theme = 'dark' }: { studioId: Studio; state: unknown; theme?: 'dark' | 'light' }) {
  const caption = { color: theme === 'light' ? tokens.color.stageCaption.light : tokens.color.stageCaption.dark, fontSize: tokens.text.off11, lineHeight: tokens.leading.off18 } as const;
  const doc = record(state);
  if (!state) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><Text style={caption}>Opening document…</Text></View>;
  const heading = (title: string, detail: string) => <View style={{ gap: tokens.spacing.fixedStack, marginBottom: tokens.spacing.off20 }}><Text style={{ color: theme === 'light' ? tokens.color.stageHeading.light : tokens.color.stageHeading.dark, fontSize: tokens.text.off22, fontWeight: tokens.fontWeight.medium }}>{title}</Text><Text style={caption}>{detail}</Text></View>;
  const paper = (children: React.ReactNode) => <View style={{ backgroundColor: tokens.color.stagePaper, minHeight: tokens.spacing.off360, padding: tokens.spacing.off28, width: '100%', maxWidth: tokens.spacing.off680, alignSelf: 'center', borderRadius: workspaceScale.radius.paper }}>{children}</View>;
  let content: React.ReactNode;
  if (studioId === 'quill') {
    content = <>{heading('Document', 'Your text and paragraph styles')}{paper(<QuillManuscript state={state} />)}</>;
  } else if (studioId === 'tally') {
    const sheet = array(doc.sheets)[doc.active ?? 0];
    const cells = record(sheet?.cells);
    content = <>{heading(sheet?.name ?? 'Workbook', 'Values and formulas · add sample data from Actions')}
      <ScrollView horizontal><View style={{ backgroundColor: tokens.color.stagePaper, borderRadius: workspaceScale.radius.paper }}>
        <View style={{ flexDirection: 'row' }}>{['', 'A', 'B', 'C', 'D', 'E'].map((v, i) => <Text key={i} style={{ width: i === 0 ? tokens.spacing.off40 : tokens.spacing.off104, padding: tokens.spacing.fixedInset, color: tokens.color.stageGridHeadText, backgroundColor: tokens.color.stageGridHead, fontSize: tokens.text.label, textAlign: 'center' }}>{v}</Text>)}</View>
        {Array.from({ length: 12 }, (_, row) => <View key={row} style={{ flexDirection: 'row' }}><Text style={{ width: tokens.spacing.off40, padding: tokens.spacing.fixedInset, color: tokens.color.stageGridHeadText, backgroundColor: tokens.color.stageGridHead, textAlign: 'center', fontSize: tokens.text.label }}>{row + 1}</Text>{['A', 'B', 'C', 'D', 'E'].map(col => <Text key={col} selectable numberOfLines={1} style={{ width: tokens.spacing.off104, minHeight: tokens.spacing.off40, borderTopWidth: tokens.borderWidth.hairline, borderRightWidth: tokens.borderWidth.hairline, borderColor: tokens.color.stageGridLine, padding: tokens.spacing.off10, color: tokens.color.stageCellText, fontSize: tokens.text.label }}>{cells[`${col}${row + 1}`]?.raw ?? ''}</Text>)}</View>)}
      </View></ScrollView></>;
  } else if (studioId === 'pitch') {
    content = <>{heading(doc.meta?.title ?? 'Untitled deck', plural(array(doc.slides).length, 'slide'))}
      {array(doc.slides).map((slide, i) => <View key={slide.id} style={{ marginBottom: tokens.spacing.fixedSection }}><Text style={[caption, { marginBottom: tokens.spacing.fixedElement }]}>Slide {i + 1}</Text>
        <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: rgba(slide.background, tokens.color.stagePaper), overflow: 'hidden' }}>
          {array(slide.objects).map(object => <View key={object.id} style={{ position: 'absolute', left: `${object.x / 9.6}%`, top: `${object.y / 5.4}%`, width: `${object.w / 9.6}%`, height: `${object.h / 5.4}%`, transform: [{ rotate: `${object.rotation_deg ?? 0}deg` }], backgroundColor: object.kind === 'rect' ? rgba(object.fill) : 'transparent' }}>
            {object.kind === 'text' ? <Text selectable style={{ color: rgba(object.text?.color, tokens.color.stageSlideText), fontSize: Math.min(object.text?.font_size ?? 24, 32), fontWeight: object.text?.bold ? '700' : '400' }}>{object.text?.content}</Text> : object.kind === 'image' ? <Text style={{ color: tokens.color.stageSlideText, fontSize: tokens.text.off11 }}>Image: {object.src}</Text> : null}
          </View>)}
          {!array(slide.objects).length && <Text style={{ color: tokens.color.stageEmptyHint, margin: tokens.spacing.fixedSection, fontSize: tokens.text.label }}>Blank slide. Add a title from Actions.</Text>}
        </View>
      </View>)}</>;
  } else if (studioId === 'prism') {
    content = <>{heading('Artboard', `${doc.width} × ${doc.height} px · ${plural(array(doc.layers).length, 'layer')}`)}
      <View style={{ alignSelf: 'center', width: '100%', maxWidth: tokens.spacing.off520, aspectRatio: (doc.width || 1) / (doc.height || 1), backgroundColor: tokens.color.stagePaper, overflow: 'hidden' }}>
        {array(doc.layers).filter(layer => layer.visible).map(layer => {
          const shape = layer.content?.shape;
          return shape ? <View key={layer.id} style={{ position: 'absolute', left: `${shape.x / doc.width * 100}%`, top: `${shape.y / doc.height * 100}%`, width: `${shape.w / doc.width * 100}%`, height: `${shape.h / doc.height * 100}%`, borderRadius: shape.kind === 'ellipse' ? 9999 : 0, /* radius-exempt: artwork */ backgroundColor: rgba(shape.fill), opacity: layer.opacity }} /> : null;
        })}
      </View>
      <Text style={[caption, { marginTop: tokens.spacing.off14 }]}>This preview shows shapes. Painted layers appear on the full canvas.</Text>
    </>;
  } else if (studioId === 'cadence' || studioId === 'splice') {
    const audio = studioId === 'cadence';
    const tracks = array(doc.tracks);
    const clips = tracks.flatMap(t => array(t.clips));
    const end = Math.max(audio ? 3840 : 10, ...clips.map(c => audio ? c.start_ticks + c.length_ticks : c.timeline_start_s + (c.out_s - c.in_s) / c.speed));
    content = <>{heading(audio ? 'Arrangement' : 'Timeline', audio ? `${doc.tempo_bpm} BPM · ${doc.time_sig?.join('/')} · ${plural(tracks.length, 'track')}` : `${doc.fps} fps · ${plural(tracks.length, 'track')}`)}
      <View style={{ gap: tokens.spacing.fixedElement }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{Array.from({ length: 5 }, (_, i) => <Text key={i} style={caption}>{audio ? `Beat ${Math.round(end * i / 4 / (Number(doc.ppq) || 960)) + 1}` : `${Math.round(end * i / 4)} s`}</Text>)}</View>
        {tracks.map((track, trackIndex) => <View key={track.id} style={{ backgroundColor: tokens.color.stageTrack, borderWidth: tokens.borderWidth.hairline, borderColor: tokens.color.stageTrackBorder, minHeight: tokens.spacing.off96, paddingTop: tokens.spacing.off28, position: 'relative', overflow: 'hidden' }}>
          <Text style={{ position: 'absolute', top: tokens.spacing.fixedElement, left: tokens.spacing.off10, color: tokens.color.stageTrackLabel, fontSize: tokens.text.off11 }}>{track.name ?? `${titleCase(String(track.kind ?? 'media'))} track ${trackIndex + 1}`}{track.muted ? ' · Muted' : ''}</Text>
          {array(track.clips).map((clip, clipIndex) => <View key={clip.id} style={{ position: 'absolute', top: tokens.spacing.fixedCanvas, bottom: tokens.spacing.fixedElement, left: `${(audio ? clip.start_ticks : clip.timeline_start_s) / end * 100}%`, width: `${(audio ? clip.length_ticks : (clip.out_s - clip.in_s) / clip.speed) / end * 100}%`, backgroundColor: audio ? tokens.color.stageClipAudio : tokens.color.stageClipVideo, borderRadius: workspaceScale.radius.control, padding: tokens.spacing.off7 }}><Text numberOfLines={1} style={{ color: tokens.color.stageOnClip, fontSize: tokens.text.micro }}>Clip {clipIndex + 1}{audio ? ` · ${plural(array(clip.notes).length, 'note')}` : ''}</Text></View>)}
        </View>)}
        {!tracks.length && <Text style={[caption, { paddingVertical: tokens.spacing.off48 }]}>No tracks yet. Add one from Actions.</Text>}
      </View>
    </>;
  } else if (studioId === 'photo') {
    const originals = Object.values(record(doc.originals)) as Data[];
    const versions = Object.values(record(doc.versions)) as Data[];
    content = <>{heading('Photo catalog', `${plural(originals.length, 'photo')} · ${plural(versions.length, 'edit')}`)}
      {originals.map(original => <View key={String(original.id)} style={{ marginBottom: tokens.spacing.off14 }}>{paper(<>
        <Text style={{ fontSize: tokens.text.off15, color: tokens.color.stagePaperTitle }}>{`${original.camera_make ?? 'Camera'} ${original.camera_model ?? ''}`.trim()}</Text>
        <Text style={{ color: tokens.color.stagePaperTextMuted, fontSize: tokens.text.off13, marginTop: tokens.spacing.off6 }}>{`${plural(original.rating ?? 0, 'star')} · ${plural(original.labels?.length ?? 0, 'label')}`}</Text>
        <Text style={{ color: tokens.color.stagePaperTextMuted, fontSize: tokens.text.label, marginTop: tokens.spacing.fixedStack }}>{plural(versions.filter(v => v.original_id === original.id).length, 'edit')}</Text>
      </>)}
      </View>)}
      {!originals.length && <Text style={[caption, { paddingVertical: tokens.spacing.fixedSection }]}>No photos yet. Add one from Actions.</Text>}
      <Text style={caption}>Your originals never change. Each edit is saved separately.</Text>
    </>;
  } else if (studioId === 'motion') {
    const layers = array(doc.layers);
    const rate = record(doc.frame_rate);
    content = <>{heading(doc.title ?? 'Composition', `${doc.width ?? '?'} × ${doc.height ?? '?'} px · ${doc.duration_s ?? '?'} s · ${rate.num && rate.den ? Math.round(rate.num / rate.den * 100) / 100 : '?'} fps · ${plural(layers.length, 'layer')}`)}
      {layers.map((layer, layerIndex) => <View key={layer.id} style={{ marginBottom: tokens.spacing.off10, backgroundColor: tokens.color.stageTrack, borderWidth: tokens.borderWidth.hairline, borderColor: tokens.color.stageTrackBorder, borderRadius: workspaceScale.radius.control, padding: tokens.spacing.off10 }}>
        <Text style={{ color: tokens.color.stageHeading.dark, fontSize: tokens.text.off13 }}>{`${layer.name ?? `Layer ${layerIndex + 1}`} · ${titleCase(String(layer.kind ?? 'layer'))}`}</Text>
        <Text style={caption}>{`Opacity ${Math.round((layer.opacity ?? 1) * 100)}%${layer.visible === false ? ' · Hidden' : ''} · ${plural(array(layer.curves).length, 'animated property', 'animated properties')}`}</Text>
      </View>)}
      {!layers.length && <Text style={[caption, { paddingVertical: tokens.spacing.fixedSection }]}>No layers yet. Add one from Actions.</Text>}
      <Text style={caption}>Add keyframes to a layer to animate it.</Text>
    </>;
  } else if (studioId === 'design') {
    const nodes = Object.values(record(doc.nodes)) as Data[];
    const root = record(record(doc.nodes)['1']);
    content = <>{heading(doc.title ?? 'Untitled design', `${plural(nodes.length, 'element')}${root.width ? ` · ${root.width} × ${root.height} px` : ''}`)}
      {nodes.filter(node => node.id !== 1).slice(0, 24).map((node, nodeIndex) => <View key={String(node.id)} style={{ marginBottom: tokens.spacing.fixedElement, backgroundColor: tokens.color.stagePaper, borderRadius: workspaceScale.radius.control, padding: tokens.spacing.off10 }}>
        <Text style={{ color: tokens.color.stagePaperText, fontSize: tokens.text.off13 }}>{`${node.name ?? `Element ${nodeIndex + 1}`} · ${titleCase(String(node.kind ?? 'element'))}`}</Text>
        <Text style={{ color: tokens.color.stagePaperTextMuted, fontSize: tokens.text.label, marginTop: tokens.spacing.off2 }}>{`${Math.round(node.width ?? 0)} × ${Math.round(node.height ?? 0)}`}</Text>
      </View>)}
      <Text style={caption}>Use Update layout in Actions after you resize a frame.</Text>
    </>;
  } else if (studioId === 'draft') {
    const count = (key: string) => Object.keys(record(doc[key])).length;
    content = <>{heading('CAD drawing', `Units: ${doc.units ?? 'mm'} · ${plural(count('points'), 'point')} · ${plural(count('segments'), 'line')} · ${plural(count('circles'), 'circle')} · ${plural(count('arcs'), 'arc')}`)}
      <View style={{ backgroundColor: tokens.color.stagePaper, borderRadius: workspaceScale.radius.paper, padding: tokens.spacing.off18 }}>
        <Text style={{ color: tokens.color.stagePaperText, fontSize: tokens.text.body }}>{`${plural(count('hatches'), 'hatch', 'hatches')} · ${plural(count('dimensions'), 'dimension')} · ${plural(count('constraints'), 'constraint')}`}</Text>
        <Text style={{ color: tokens.color.stagePaperTextMuted, fontSize: tokens.text.label, marginTop: tokens.spacing.fixedElement }}>Constraints keep lines and points where you set them.</Text>
      </View>
          </>;
  } else {
    content = <>{heading('PDF overview', plural(Number(doc.pages ?? 0), 'page'))}
      {array(doc.page_details).map((page, i) => <View key={i} style={{ marginBottom: tokens.spacing.off18 }}>{paper(<><Text style={{ fontSize: tokens.text.off28, color: tokens.color.stagePaperTitle, marginBottom: tokens.spacing.fixedInset }}>{String(i + 1).padStart(2, '0')}</Text><Text style={{ color: tokens.color.stagePaperTextMuted, fontSize: tokens.text.off13 }}>Rotation {page.rotate ?? 0}°</Text><Text style={{ color: tokens.color.stagePaperTextMuted, fontSize: tokens.text.off13, marginTop: tokens.spacing.fixedElement }}>{plural(array(page.annots).length, 'note')}</Text></>)}</View>)}
      <Text style={caption}>Each page with its rotation and notes.</Text>
    </>;
  }
  return <ScrollView testID={`stage-${studioId}`} style={{ flex: 1 }} contentContainerStyle={{ padding: tokens.spacing.fixedSection, paddingTop: tokens.spacing.fixedInset, paddingBottom: tokens.spacing.off40 }}>{content}</ScrollView>;
}
