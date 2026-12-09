import { Resizer } from '#uilib/components/ui/Resizer';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

const panes = (n: number) =>
  Array.from({ length: n }, (_, i) => <span key={i}>Pane {i + 1}</span>);

const widthOf = (text: string) =>
  screen
    .getByText(text)
    .closest<HTMLElement>('[data-slot="resizer-pane"]')!
    .style.getPropertyValue('--width');

describe('Resizer', () => {
  beforeEach(() => window.localStorage.clear());

  it('renders a handle between each pair of panes', () => {
    render(<Resizer content={panes(3)} />);
    expect(screen.getAllByRole('separator')).toHaveLength(2);
    expect(widthOf('Pane 1')).toBe('33.3333%');
  });

  it('starts from the given sizes', () => {
    render(<Resizer sizes={[20, 80]} content={panes(2)} />);
    expect(widthOf('Pane 1')).toBe('20%');
    expect(widthOf('Pane 2')).toBe('80%');
    expect(screen.getByRole('separator')).toHaveAttribute('aria-valuenow', '20');
  });

  it('moves the boundary with the arrow keys and keeps the pair total', () => {
    render(<Resizer sizes={[40, 60]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(widthOf('Pane 1')).toBe('41%');
    expect(widthOf('Pane 2')).toBe('59%');
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(widthOf('Pane 1')).toBe('31%');
    expect(handle).toHaveAttribute('aria-valuenow', '31');
  });

  it('stops at a pane min', () => {
    render(<Resizer sizes={[40, 60]} minWidths={[30, 25]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(widthOf('Pane 1')).toBe('30%');
    fireEvent.keyDown(handle, { key: 'End' });
    expect(widthOf('Pane 1')).toBe('75%');
  });

  it('remembers sizes under its key and restores them', () => {
    const { unmount } = render(
      <Resizer rememberKey="t" sizes={[50, 50]} content={panes(2)} />,
    );
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(JSON.parse(window.localStorage.getItem('uilib:resizer:t')!)).toEqual([51, 49]);
    unmount();

    render(<Resizer rememberKey="t" sizes={[50, 50]} content={panes(2)} />);
    expect(widthOf('Pane 1')).toBe('51%');
  });

  it('ignores remembered sizes for a different pane count', () => {
    window.localStorage.setItem('uilib:resizer:t', JSON.stringify([10, 20, 70]));
    render(<Resizer rememberKey="t" content={panes(2)} />);
    expect(widthOf('Pane 1')).toBe('50%');
  });

  it('uses the vertical keys in a column', () => {
    render(<Resizer vertical sizes={[50, 50]} content={panes(2)} />);
    const handle = screen.getByRole('separator');
    expect(handle).toHaveAttribute('aria-orientation', 'horizontal');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(widthOf('Pane 1')).toBe('50%');
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(widthOf('Pane 1')).toBe('51%');
  });
});
