-- Confirmação do e-mail institucional no cadastro
ALTER TABLE "Usuario" ADD COLUMN "emailConfirmadoEm" TIMESTAMP(3),
ADD COLUMN "tokenConfirmacaoHash" TEXT,
ADD COLUMN "tokenConfirmacaoExpiraEm" TIMESTAMP(3);

CREATE UNIQUE INDEX "Usuario_tokenConfirmacaoHash_key" ON "Usuario"("tokenConfirmacaoHash");

-- Contas que já existiam continuam entrando normalmente
UPDATE "Usuario" SET "emailConfirmadoEm" = "criadoEm";
