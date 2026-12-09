import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { WordCraftSession, type WordCraftEditorHandle, type WordCraftEvents } from './wordcraft-session';

export { isWordCraftDocumentTool, wordCraftDocumentTools, type WordCraftDocumentTool, isWordCraftRibbonTab, wordCraftRibbonTabs, type WordCraftRibbonTab } from './wordcraft-ribbon';
export type { WordCraftEditorHandle, WordCraftFile, WordCraftWrite } from './wordcraft-session';

export interface WordCraftEditorProps extends WordCraftEvents {
  style?: StyleProp<ViewStyle>;
}

const androidPage = 'file:///android_asset/ForgeWordCraft/index.html';
const iosPage = 'ForgeWordCraft.bundle/index.html';

function isEditorPage(url: string) {
  if (Platform.OS === 'android') return url === androidPage;
  return url === iosPage || (url.startsWith('file:///') && url.endsWith('/' + iosPage));
}

/** Offline WordCraft canvas for Android and iOS. Provision its page at app build time. */
export const WordCraftEditor = forwardRef<WordCraftEditorHandle, WordCraftEditorProps>(function WordCraftEditor(props, ref) {
  const view = useRef<WebView<object>>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  const active = useRef<WordCraftSession | null>(null);
  const session = () => {
    if (!active.current) {
      active.current = new WordCraftSession(message => {
        if (!view.current) throw new Error('WordCraft view is unavailable.');
        const json = JSON.stringify(message).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        view.current.injectJavaScript(`window.NitroQuillWordCraft.send(${json}); true;`);
      }, () => callbacks.current);
    }
    return active.current;
  };
  const watchRibbon = !!props.onRibbonTabChange;
  const configureRibbon = () => {
    view.current?.injectJavaScript(`window.NitroQuillWordCraft?.watchRibbon?.(${!!callbacks.current.onRibbonTabChange}); true;`);
  };
  useEffect(configureRibbon, [watchRibbon]);
  useImperativeHandle(ref, () => ({
    open: file => session().open(file),
    requestSave: () => session().requestSave(),
    openDocumentTool: tool => session().openDocumentTool(tool),
    selectRibbonTab: tab => session().selectRibbonTab(tab),
    isDirty: () => session().isDirty(),
    retrySave: () => session().retrySave(),
  }), []);
  useEffect(() => () => { active.current?.close(); active.current = null; }, []);

  return <WebView<object> ref={view} style={[{ flex: 1 }, props.style]}
    source={{ uri: Platform.OS === 'android' ? androidPage : iosPage }}
    allowingReadAccessToURL="ForgeWordCraft.bundle"
    allowFileAccess allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
    originWhitelist={['*']} onShouldStartLoadWithRequest={request => isEditorPage(request.url)}
    javaScriptEnabled domStorageEnabled keyboardDisplayRequiresUserAction={false} setSupportMultipleWindows={false}
    onLoadEnd={configureRibbon}
    onMessage={event => {
      // Android's WebMessageListener reports an opaque origin for local files.
      const { url, data } = event.nativeEvent;
      if (isEditorPage(url) || (Platform.OS === 'android' && (url === 'null' || url === 'file://' || url === 'file:'))) {
        session().receive(data);
      }
    }}
    onError={event => session().fail(new Error(event.nativeEvent.description))}
    onContentProcessDidTerminate={() => session().fail(new Error('The WordCraft web process stopped.'))}
    onRenderProcessGone={() => session().fail(new Error('The WordCraft web process stopped.'))}
  />;
});
