import { GUIDE, withoutDocTitle } from '../../features/update/docs';
import { MarkdownLite } from '../../shared/ui/MarkdownLite/MarkdownLite';
import { Header, Page } from '../../shared/ui/Page/Page';

export default function GuideScreen() {
  return (
    <Page header={<Header title="Как пользоваться" />}>
      <MarkdownLite text={withoutDocTitle(GUIDE)} />
    </Page>
  );
}
