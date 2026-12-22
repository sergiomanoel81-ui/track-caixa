# Caixa da turma

App web (PWA) pra administrar o caixa entre amigos: cada mês uma pessoa pega o montante, na ordem do sorteio.

- **Mês atual:** quem pega, prazo, quem falta pagar (e pra quem deve) e quem já pagou.
- **Caderninho:** tabela de pessoas por mês, com ✓ pago e ✕ atrasado.
- **Mandar no grupo:** gera uma imagem ou um texto pronto pro WhatsApp.

Os dados ficam só no aparelho de quem usa (localStorage), com backup em arquivo. Nada é enviado pra servidor.

HTML, CSS e JavaScript puros, sem build. Ao publicar mudança, suba o número da versão em `index.html`, `sw.js` e `app.js`.
