import { CHANGELOG, changelogUntil, withoutDocTitle } from '../../features/update/docs';
import { currentAppVersion } from '../../features/update/install';
import { MarkdownLite } from '../../shared/ui/MarkdownLite/MarkdownLite';
import { Header, Page } from '../../shared/ui/Page/Page';

export default function ChangelogScreen() {
  return (
    <Page header={<Header title="Что нового" />}>
      <MarkdownLite text={withoutDocTitle(changelogUntil(CHANGELOG, currentAppVersion()) || CHANGELOG)} />
    </Page>
  );
}
