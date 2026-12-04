import { Request, Response, NextFunction } from 'express';

// Qualquer rota que não exista responde em JSON, como o resto da API
export function rotaInexistente(req: Request, res: Response) {
  res.status(404).json({ error: 'Rota não encontrada.' });
}

// Erros que escaparam dos controllers (ou vieram do próprio Express, como um
// JSON malformado) também viram JSON, sem expor detalhes internos
export function tratarErros(
  erro: { type?: string; status?: number; statusCode?: number },
  req: Request,
  res: Response,
  // O Express só reconhece o tratador de erros com 4 parâmetros
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
) {
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'O corpo da requisição não é um JSON válido.' });
  }
  if (erro.type === 'entity.too.large') {
    return res.status(413).json({ error: 'O corpo da requisição é grande demais.' });
  }

  const status = erro.status ?? erro.statusCode;
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ error: 'Requisição inválida.' });
  }

  console.error(erro);
  return res.status(500).json({ error: 'Erro interno do servidor.' });
}
