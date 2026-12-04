import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AbasDaSecao from '../../src/components/AbasDaSecao';
import { ENTRADA_DO_MENU } from '../../src/utils/secoes';

describe('abas das seções agrupadas', () => {
  it('liga Recursos e Acessórios e marca a tela atual', () => {
    render(
      <MemoryRouter initialEntries={['/accessories']}>
        <AbasDaSecao secao="inventario" />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /Recursos/ })).toHaveAttribute('href', '/resources');
    expect(screen.getByRole('link', { name: /Acessórios/ })).toHaveClass('is-active');
    expect(screen.getByRole('link', { name: /Recursos/ })).not.toHaveClass('is-active');
  });

  it('mantém marcada no menu a entrada da seção', () => {
    expect(ENTRADA_DO_MENU['/accessories']).toBe('/resources');
    expect(ENTRADA_DO_MENU['/resources']).toBe('/resources');
    expect(ENTRADA_DO_MENU['/users']).toBe('/shifts');
    expect(ENTRADA_DO_MENU['/approvals']).toBeUndefined();
  });
});
