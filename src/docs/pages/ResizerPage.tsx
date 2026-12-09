import { useEffect, useRef } from 'react';

import { PageContentSection } from '#uilib/components/ui/Page';
import { Resizer } from '#uilib/components/ui/Resizer';
import ResizerGuidance from '#uilib/components/ui/Resizer/AGENT.md';

import { AppPageHeader } from '../components/AppPageHeader/AppPageHeader';
import { DocsGuidance } from '../components/DocsGuidance/DocsGuidance';
import { DocsHeaderActions } from '../docsHeaderActions';
import S from './ResizerPage.styl';

/** Shows the pane's current size, read from the `--width` / `--height` its Resizer writes. */
function SizeLabel({ showPx = false }: { showPx?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = ref.current;
    const pane = node?.closest<HTMLElement>('[data-slot="resizer-pane"]');
    if (!node || !pane) return;

    const sync = () => {
      const pct =
        pane.style.getPropertyValue('--width') ||
        pane.style.getPropertyValue('--height');
      node.textContent = showPx
        ? `${pct} · ${Math.round(pane.offsetWidth)}px`
        : pct;
    };

    sync();
    const mo = new MutationObserver(sync);
    mo.observe(pane, { attributes: true, attributeFilter: ['style'] });
    const ro = showPx ? new ResizeObserver(sync) : null;
    ro?.observe(pane);
    return () => {
      mo.disconnect();
      ro?.disconnect();
    };
  }, [showPx]);

  return <span className={S.size} ref={ref} />;
}

function Pane({ name, showPx }: { name: string; showPx?: boolean }) {
  return (
    <div className={S.pane}>
      <span>{name}</span>
      <SizeLabel showPx={showPx} />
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
              <Pane key="a" name="A ≥ 120px" showPx />,
              <Pane key="b" name="B ≥ 20%" showPx />,
              <Pane key="c" name="C ≥ 80px" showPx />,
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
