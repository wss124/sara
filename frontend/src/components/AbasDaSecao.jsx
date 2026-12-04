import { NavLink } from 'react-router-dom';
import { SECOES } from '../utils/secoes';

function AbasDaSecao({ secao }) {
  return (
    <nav className="secao-abas" aria-label="Seções">
      {SECOES[secao].map((a) => (
        <NavLink
          key={a.para}
          to={a.para}
          className={({ isActive }) => `secao-aba${isActive ? ' is-active' : ''}`}
        >
          {a.icone} {a.rotulo}
        </NavLink>
      ))}
    </nav>
  );
}

export default AbasDaSecao;
