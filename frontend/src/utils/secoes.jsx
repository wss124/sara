import { AppstoreOutlined, PaperClipOutlined, ClockCircleOutlined, TeamOutlined } from '@ant-design/icons';

// Telas que dividem uma mesma entrada do menu. Cada aba continua sendo uma
// página própria (com URL própria); a barra só liga uma à outra.
export const SECOES = {
  inventario: [
    { para: '/resources', rotulo: 'Recursos', icone: <AppstoreOutlined /> },
    { para: '/accessories', rotulo: 'Acessórios', icone: <PaperClipOutlined /> },
  ],
  configuracoes: [
    { para: '/shifts', rotulo: 'Turnos e prazos', icone: <ClockCircleOutlined /> },
    { para: '/users', rotulo: 'Usuários', icone: <TeamOutlined /> },
  ],
};

// Entrada do menu lateral que fica marcada em cada tela agrupada
export const ENTRADA_DO_MENU = Object.fromEntries(
  Object.values(SECOES).flatMap((abas) => abas.map((a) => [a.para, abas[0].para]))
);
