import { render } from '@testing-library/react';

import {
  Table,
  TableCellValue,
  TableHead,
  TableHeader,
  TableRow,
} from './Table';

describe('TableCellValue', () => {
  // A <caption> inside a <th> is invalid HTML (React's hydration error).
  it('renders a div, not a caption, inside a header cell', () => {
    const { container } = render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              <TableCellValue>
                Lag
                <span>
                  <svg />
                </span>
              </TableCellValue>
            </TableHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    expect(container.querySelector('caption')).toBeNull();
    const value = container.querySelector('th > [data-slot="table-cell-value"]');
    expect(value?.tagName).toBe('DIV');
  });
});
