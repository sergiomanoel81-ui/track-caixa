// Gera o pronto.json (caixa cifrado com AES-256-GCM) e mostra o link que abre ele.
// Uso: node ferramentas/cifrar.js caminho/do/backup.json
// A chave só existe no link: nunca coloque ela, nem o backup, no repositório.
const { webcrypto: c } = require("crypto"), fs = require("fs"), path = require("path");
(async () => {
  const dados = new TextEncoder().encode(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[2], "utf8"))));
  const chave = c.getRandomValues(new Uint8Array(32)), iv = c.getRandomValues(new Uint8Array(12));
  const k = await c.subtle.importKey("raw", chave, "AES-GCM", false, ["encrypt"]);
  const cif = await c.subtle.encrypt({ name: "AES-GCM", iv }, k, dados);
  const b64 = (b) => Buffer.from(b).toString("base64url");
  fs.writeFileSync(path.join(__dirname, "..", "pronto.json"), JSON.stringify({ iv: b64(iv), dados: b64(cif) }) + "\n");
  console.log("https://sergiomanoel81-ui.github.io/caixa-da-turma/#abrir=" + b64(chave));
})();
