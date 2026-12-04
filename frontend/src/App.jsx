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
