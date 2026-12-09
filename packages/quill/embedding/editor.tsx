import { forwardRef } from 'react';
import { View, Text, ScrollView, TextInput } from 'react-native';
import {
  QuillEditor as EditorSurface, createQuillEditorUI,
  type QuillEditorHandle, type QuillEditorProps as SurfaceProps,
} from '@nitro-forge/studio-workspace/quill-editor';

export type { QuillEditorHandle };
export type QuillEditorProps = Omit<SurfaceProps, 'components'> & { components?: SurfaceProps['components'] };
const defaults = createQuillEditorUI({
  View, Text,
  ScrollView: ScrollView as unknown as SurfaceProps['components']['ScrollView'],
  TextInput: TextInput as unknown as SurfaceProps['components']['TextInput'],
});

export const QuillEditor = forwardRef<QuillEditorHandle, QuillEditorProps>(function QuillEditor(
  { components = defaults, ...props }, ref,
) {
  return <EditorSurface {...props} components={components} ref={ref} />;
});
