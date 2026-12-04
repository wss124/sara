import 'antd/dist/reset.css';
import { ConfigProvider } from 'antd';
import ptBR from 'antd/locale/pt_BR';
import dayjs from 'dayjs';
import 'dayjs/locale/pt-br';
import AppRoutes from './routes/AppRoutes';

dayjs.locale('pt-br');

// Paleta institucional: azul-marinho como cor principal dos componentes do Ant Design.
// A fonte e as cores de texto seguem as definidas em index.css.
const theme = {
  token: {
    colorPrimary: '#0b2149',
    colorLink: '#050f24',
    fontFamily: "'Inter Variable', 'Segoe UI', Roboto, sans-serif",
    colorText: '#1f2733',
    colorTextSecondary: '#555e6c',
    colorTextDescription: '#6b7280',
    colorBorderSecondary: '#e6e9f0',
    borderRadius: 10,
    borderRadiusLG: 18,
    controlHeight: 36,
    controlHeightLG: 42,
  },
  // Componentes ajustados para combinar com os cards das páginas (styles/padrao.css)
  components: {
    Button: { borderRadius: 999, borderRadiusLG: 999, borderRadiusSM: 999, fontWeight: 500 },
    Table: {
      headerBg: '#f7f9fc',
      headerSplitColor: 'transparent',
      rowHoverBg: '#f5f7fb',
      cellPaddingBlock: 14,
    },
    Modal: { borderRadiusLG: 20, titleFontSize: 18 },
    Tag: { borderRadiusSM: 999 },
    Segmented: { itemSelectedColor: '#0b2149' },
    Alert: { borderRadiusLG: 14 },
  },
};

function App() {
  return (
    <ConfigProvider theme={theme} locale={ptBR}>
      <AppRoutes />
    </ConfigProvider>
  );
}

export default App;
