import { Badge } from '@nitro-forge/studio-workspace/ui';
import { Page, Header, Section, Heading, Paragraph, Link, Text } from '@nyc-tron/ui/components/html';
import { ForgeIcon } from '@nitro-forge/icons/native';
import type { Studio } from '@nitro-forge/studio-layout';
import { videoTask } from '../../example/src/video-routes';
import { APP_MANIFESTS as APPS, APP_MARKS } from '@nitro-forge/studio-workspace/apps';
import { AppMark } from '../../../packages/studio-workspace/production-web/mark.web';
import { LauncherArt } from './launcher-art';

/** Photo, Design and Draft have no launcher icon in the brand family yet, so they use a Forge glyph and steel. */
const unbranded = '#AEB6C6';
const hasMark = (id: string): id is keyof typeof APP_MARKS => id in APP_MARKS;

/** Independent applications; session badges reflect apps actually opened here. */
export function AppLauncher({ opened }: { opened: readonly Studio[] }) {
  return <Section className="app-launcher" aria-labelledby="apps-heading">
    <Header className="launcher-heading">
      <Heading level={1} id="apps-heading">What are you making?</Heading>
      <Paragraph className="launcher-intro">Each app keeps its document open while you move between them. Save before you close this tab.</Paragraph>
    </Header>
    <Heading level={2} className="launcher-all">All applications</Heading>
    <Page className="app-list">{Object.entries(APPS).map(([id, manifest]) => {
      if (id === 'motion') return null;
      const info = id === 'splice' ? { ...manifest, ...videoTask } : manifest;
      const isOpen = opened.includes(id as Studio);
      const name = id[0]!.toUpperCase() + id.slice(1);
      const hue = hasMark(id) ? APP_MARKS[id].colour : unbranded;
      return <Link className="launch-tile" key={id} href={`#/apps/${id}`} title={info.detail}
        aria-label={`${isOpen ? 'Continue in' : 'Open'} ${name} — ${info.task}`}>
        <LauncherArt id={id} hue={hue} />
        <Page className="launch-label">
          {hasMark(id) ? <AppMark id={id} size={36} />
            : <Text className="launch-glyph" aria-hidden><ForgeIcon name={info.glyph} size={20} color={hue} appearance="dark" surfaceColor="#1C1F25" reducedMotion /></Text>}
          <Page className="launch-copy">
            <Heading level={3} className="app-name">{name}</Heading>
            <Text className="app-category">{info.category}</Text>
          </Page>
          {isOpen && <Badge label="Open" tone="neutral" size="xs" className="rounded-sm overflow-hidden" />}
        </Page>
      </Link>;
    })}</Page>
    {import.meta.env.DEV && <Link className="back-link" href="#/apps/motion/nfd">Open a Motion NFD document</Link>}
  </Section>;
}
