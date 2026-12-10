import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChangeIndicatorView } from './ChangeIndicatorView';

// @spec CHART-COLOR-002, CHART-COLOR-004
describe('a judged change', () => {
  it('reads as an arrow, the change, and the judgment in words, with its color', () => {
    const { container } = render(<ChangeIndicatorView changePercent={-9.83} direction="LOWER" />);
    const indicator = container.firstElementChild as HTMLElement;
    expect(indicator).toHaveTextContent('▼ −9.8% better');
    expect(indicator).toHaveClass('change', 'change--better');
    expect(screen.getByText('▼')).toHaveAttribute('aria-hidden', 'true');
  });

  it('reads worse when the change goes the wrong way', () => {
    const { container } = render(<ChangeIndicatorView changePercent={4.2} direction="LOWER" />);
    expect(container.firstElementChild).toHaveTextContent('▲ +4.2% worse');
    expect(container.firstElementChild).toHaveClass('change--worse');
  });
});

// @spec CHART-COLOR-003
describe('an unjudged change', () => {
  it('reads up or down in a neutral color', () => {
    const { container } = render(<ChangeIndicatorView changePercent={12.5} direction={null} />);
    expect(container.firstElementChild).toHaveTextContent('▲ +12.5% up');
    expect(container.firstElementChild).toHaveClass('change--neutral');
    expect(container.firstElementChild).not.toHaveTextContent(/better|worse/);
  });
});

// @spec CHART-COLOR-005
describe('no change', () => {
  it('reads "No change" with no arrow', () => {
    const { container } = render(<ChangeIndicatorView changePercent={0} direction="HIGHER" />);
    expect(container.firstElementChild).toHaveTextContent(/^No change$/);
    expect(container.firstElementChild).toHaveClass('change--neutral');
  });
});
