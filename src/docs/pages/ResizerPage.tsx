import { useEffect, useRef } from 'react';

import { PageContentSection } from '#uilib/components/ui/Page';
import { Resizer } from '#uilib/components/ui/Resizer';
import ResizerGuidance from '#uilib/components/ui/Resizer/AGENT.md';

import { AppPageHeader } from '../components/AppPageHeader/AppPageHeader';
import { DocsGuidance } from '../components/DocsGuidance/DocsGuidance';
import { DocsHeaderActions } from '../docsHeaderActions';
import S from './ResizerPage.styl';

/** Shows the pane's drawn size: px, and its share of the container. */
function SizeLabel() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = ref.current;
    const pane = node?.closest<HTMLElement>('[data-slot="resizer-pane"]');
    const root = pane?.closest<HTMLElement>('[data-slot="resizer"]');
    if (!node || !pane || !root) return;

    const sync = () => {
      const vertical = getComputedStyle(root).flexDirection === 'column';
      const own = vertical ? pane.offsetHeight : pane.offsetWidth;
      const total = vertical ? root.offsetHeight : root.offsetWidth;
      const pct = total ? Math.round((own / total) * 100) : 0;
      node.textContent = `${Math.round(own)}px · ${pct}%`;
    };

    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(pane);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  return <span className={S.size} ref={ref} />;
}

function Pane({ name }: { name: string }) {
  return (
    <div className={S.pane}>
      <span>{name}</span>
      <SizeLabel />
    </div>
  );
}

export default function ResizerPage() {
  return (
    <>
      <AppPageHeader
        breadcrumbs={[{ label: 'Resizer' }]}
        title="Resizer"
        subheader="Panes with drag handles between them."
        actions={<DocsHeaderActions />}
      />
      <DocsGuidance source={ResizerGuidance} />
      <PageContentSection>
        <p className={S.subtitle}>Three panes, remembered in this browser</p>
        <div className={S.box}>
          <Resizer
            rememberKey="docs-resizer-horizontal"
            content={[
              <Pane key="a" name="A" />,
              <Pane key="b" name="B" />,
              <Pane key="c" name="C" />,
            ]}
          />
        </div>
      </PageContentSection>
      <PageContentSection>
        <p className={S.subtitle}>Initial sizes and mins (px and %)</p>
        <div className={S.box}>
          <Resizer
            sizes={[20, 50, 30]}
            minWidths={['120px', '20%', '80px']}
            content={[
              <Pane key="a" name="A ≥ 120px" />,
              <Pane key="b" name="B ≥ 20%" />,
              <Pane key="c" name="C ≥ 80px" />,
            ]}
          />
        </div>
      </PageContentSection>
      <PageContentSection>
        <p className={S.subtitle}>
          A px pane (stays 240px when the window resizes, min 200px) and two %
          panes with the same min
        </p>
        <div className={S.box}>
          <Resizer
            sizes={['240px', 60, 40]}
            minWidths={['200px', '200px', '200px']}
            content={[
              <Pane key="nav" name="Nav 240px ≥ 200px" />,
              <Pane key="main" name="Main ≥ 200px" />,
              <Pane key="side" name="Side ≥ 200px" />,
            ]}
          />
        </div>
      </PageContentSection>
      <PageContentSection>
        <p className={S.subtitle}>Vertical</p>
        <div className={S.boxTall}>
          <Resizer
            vertical
            content={[
              <Pane key="top" name="Top" />,
              <Pane key="bottom" name="Bottom" />,
            ]}
          />
        </div>
      </PageContentSection>
    </>
  );
}
