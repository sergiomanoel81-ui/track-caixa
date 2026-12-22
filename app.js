"use strict";
/* Track Caixa: tudo fica no localStorage deste aparelho, nada sai daqui sozinho. */
const CHAVE = "caixa_da_turma";
const VERSAO = "4";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1);
const novoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const dois = (n) => String(n).padStart(2, "0");
const reais = (n) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

let caixa = carregar();
let aba = "mes";
let mesVisto = null; // null = acompanha o mês do calendário
let rascunho = null;
let compart = null;

/* ---------- dados ---------- */
function validar(d) {
  if (!d || typeof d !== "object" || !Array.isArray(d.pessoas)) return null;
  const pessoas = d.pessoas
    .filter((p) => p && /^[a-z0-9]{1,40}$/.test(p.id) && typeof p.nome === "string" && p.nome.trim())
    .map((p) => ({ id: p.id, nome: p.nome.trim().slice(0, 40) }));
  const valor = Number(d.valor), dia = Number(d.dia);
  if (pessoas.length < 2 || pessoas.length !== d.pessoas.length || new Set(pessoas.map((p) => p.id)).size !== pessoas.length) return null;
  if (!(valor > 0) || !Number.isInteger(dia) || dia < 1 || dia > 31 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(d.inicio)) return null;
  const pagos = {}, ids = new Set(pessoas.map((p) => p.id));
  for (const [k, v] of Object.entries(d.pagos || {})) {
    const [id, mes] = k.split("|");
    if (ids.has(id) && /^\d+$/.test(mes) && +mes < pessoas.length) pagos[id + "|" + +mes] = /^\d{4}-\d\d-\d\d$/.test(v) ? v : "";
  }
  return { v: 1, nome: String(d.nome || "").trim().slice(0, 40) || "Track Caixa", valor, dia, inicio: d.inicio, pessoas, pagos };
}
function carregar() {
  try { return validar(JSON.parse(localStorage.getItem(CHAVE))); } catch { return null; }
}
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(caixa)); return true; }
  catch { avisar("Não consegui salvar neste aparelho. Baixe um backup."); return false; }
}

/* ---------- contas ---------- */
const total = () => caixa.pessoas.length;
function hoje() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
const hojeISO = () => { const d = hoje(); return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`; };
function indiceHoje(inicio = caixa.inicio) {
  const [a, m] = inicio.split("-").map(Number), d = hoje();
  return (d.getFullYear() - a) * 12 + d.getMonth() + 1 - m;
}
const mesAtual = () => Math.max(0, Math.min(total() - 1, indiceHoje()));
const mesNaTela = () => (mesVisto === null ? mesAtual() : Math.max(0, Math.min(total() - 1, mesVisto)));
function vencimento(k) {
  const [a, m] = caixa.inicio.split("-").map(Number);
  const ultimo = new Date(a, m + k, 0).getDate();
  return new Date(a, m - 1 + k, Math.min(caixa.dia, ultimo));
}
const nomeMes = (k) => MESES[vencimento(k).getMonth()];
const curto = (k) => nomeMes(k).slice(0, 3);
const diaMes = (d) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
const quemPega = (k) => caixa.pessoas[k];
const atrasado = (k) => hoje() > vencimento(k);
// Quem pega não deve pra si mesmo: a parte dele já conta como paga.
const pagou = (p, k) => quemPega(k).id === p.id || (p.id + "|" + k) in caixa.pagos;
function dividas(p, k) {
  const de = k > indiceHoje() ? k : 0, r = [];
  for (let i = de; i <= k; i++) if (!pagou(p, i)) r.push(i);
  return r;
}
function resumo(k) {
  const pagaram = caixa.pessoas.filter((p) => pagou(p, k));
  const devem = caixa.pessoas.map((p) => ({ p, meses: dividas(p, k) })).filter((x) => x.meses.length)
    .sort((a, b) => b.meses.length - a.meses.length);
  return { pagaram, devem, aberto: devem.reduce((s, x) => s + x.meses.length, 0) * caixa.valor };
}
function prazo(k) {
  const v = vencimento(k), n = Math.round((v - hoje()) / 864e5);
  if (n === 0) return `Vence hoje, ${diaMes(v)}`;
  if (n > 0) return `Vence ${diaMes(v)}, ${n === 1 ? "falta 1 dia" : `faltam ${n} dias`}`;
  return `Venceu em ${diaMes(v)}`;
}

/* ---------- telas ---------- */
function desenhar() {
  $("#topo").hidden = !caixa;
  if (!caixa) return telaInicio();
  document.title = caixa.nome;
  $("#topo").innerHTML = `<div class="faixa"><div class="linha"><div><h1>${esc(caixa.nome)}</h1>
    <p class="suave">${total()} pessoas, ${reais(caixa.valor)} por mês</p></div>
    <button class="icone" data-a="ajustes">Ajustes</button></div>
    <div class="abas" role="tablist"><button role="tab" data-a="aba" data-v="mes" aria-selected="${aba === "mes"}">Mês atual</button>
    <button role="tab" data-a="aba" data-v="caderno" aria-selected="${aba === "caderno"}">Caderninho</button></div></div>`;
  aba === "mes" ? telaMes() : telaCaderno();
}
const rodape = `<div class="rodape"><button class="forte cheio" data-a="compartilhar">Mandar no grupo</button></div>`;

function telaMes() {
  const k = mesNaTela(), q = quemPega(k), r = resumo(k), c = indiceHoje();
  const situacao = c >= total() && k === total() - 1 ? "Último mês, caixa encerrado" : `Mês ${k + 1} de ${total()}`;
  $("#tela").innerHTML = `
  <div class="meses"><button data-a="mes" data-v="${k - 1}" aria-label="Mês anterior" ${k ? "" : "disabled"}>‹</button>
    <div><h2>${maiuscula(nomeMes(k))} de ${vencimento(k).getFullYear()}</h2><p class="suave">${situacao}</p></div>
    <button data-a="mes" data-v="${k + 1}" aria-label="Próximo mês" ${k < total() - 1 ? "" : "disabled"}>›</button></div>
  <section class="pega"><p class="suave">Quem pega</p><p class="nome">${esc(q.nome)}</p><p class="valor">${reais(caixa.valor * total())}</p>
    <p class="prazo">${prazo(k)}</p>
    <progress max="${total()}" value="${r.pagaram.length}" aria-label="Pagamentos do mês"></progress>
    <p class="suave">${r.pagaram.length} de ${total()} pagaram${r.pagaram.length < total() ? `, faltam ${reais((total() - r.pagaram.length) * caixa.valor)}` : ""}</p></section>
  <div class="linha secao"><h2>Falta pagar</h2>${r.aberto ? `<b>${reais(r.aberto)}</b>` : ""}</div>
  <div class="lista">${r.devem.map(({ p, meses }) => `<div class="item">
    <div class="linha"><b>${esc(p.nome)}</b><span class="selo ${meses.some(atrasado) ? "s-atraso" : "s-falta"}">${reais(meses.length * caixa.valor)}</span></div>
    ${meses.map((i) => `<div class="linha"><span class="suave">deve a ${esc(quemPega(i).nome)} (${nomeMes(i)})${atrasado(i) ? ", atrasado" : ""}</span>
      <button class="marcar" data-a="pagar" data-p="${p.id}" data-k="${i}" aria-label="Marcar ${esc(p.nome)} como pago em ${nomeMes(i)}">Pagou</button></div>`).join("")}
    </div>`).join("") || `<p class="vazio">Ninguém deve nada. Tudo certo por aqui.</p>`}</div>
  <h2 class="secao">Já pagou</h2>
  <div class="lista">${r.pagaram.map((p) => {
    const d = caixa.pagos[p.id + "|" + k];
    return `<div class="item linha"><div><b>${esc(p.nome)}</b>${d ? `<p class="suave">em ${d.slice(8)}/${d.slice(5, 7)}</p>` : ""}</div>
    ${p.id === q.id ? `<span class="selo s-ok">Pega este mês</span>` : `<button class="leve" data-a="desfazer" data-p="${p.id}" data-k="${k}" aria-label="Desfazer pagamento de ${esc(p.nome)}">Desfazer</button>`}</div>`;
  }).join("")}</div>${rodape}`;
}

function celula(p, k) {
  const c = mesAtual();
  if (quemPega(k).id === p.id) return `<span class="vez">pega</span>`;
  const [cls, txt, diz] = pagou(p, k) ? ["c-ok", "✓", "pago"] : atrasado(k) ? ["c-atraso", "✕", "atrasado"] : k <= c ? ["c-falta", "falta", "falta pagar"] : ["c-nada", "·", "ainda não venceu"];
  return `<button class="${cls}" data-a="alternar" data-p="${p.id}" data-k="${k}" aria-label="${esc(p.nome)}, ${nomeMes(k)}: ${diz}">${txt}</button>`;
}
function telaCaderno() {
  const antes = $(".rolar")?.scrollLeft, c = mesAtual(), r = resumo(c), ks = caixa.pessoas.map((_, k) => k);
  $("#tela").innerHTML = `<div class="rolar" tabindex="0" role="region" aria-label="Tabela de pagamentos"><table>
  <thead><tr><th scope="col" class="suave">Quem pega</th>${ks.map((k) => `<th scope="col" class="${k === c ? "agora" : ""}"><b>${maiuscula(curto(k))}/${String(vencimento(k).getFullYear()).slice(2)}</b><small>${esc(quemPega(k).nome)}</small></th>`).join("")}</tr></thead>
  <tbody>${caixa.pessoas.map((p) => `<tr><th scope="row">${esc(p.nome)}</th>${ks.map((k) => `<td class="${k === c ? "agora" : ""}">${celula(p, k)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
  <div class="legenda suave"><span>✓ pago</span><span>falta: ainda no prazo</span><span>✕ atrasado</span></div>
  <p class="suave">Toque num quadrinho pra marcar ou desmarcar.</p>
  <div class="linha secao"><h2>Em aberto até ${nomeMes(c)}</h2><b>${reais(r.aberto)}</b></div>${rodape}`;
  const cx = $(".rolar");
  cx.scrollLeft = antes ?? Math.max(0, $("thead .agora").offsetLeft - $("thead th").offsetWidth - 64);
}

function telaInicio() {
  const d = new Date();
  $("#tela").innerHTML = `<form id="inicio" novalidate><h1>Montar o caixa</h1><p class="suave">Leva um minuto. Dá pra mudar tudo depois em Ajustes.</p>
  <label>Nome do caixa<input name="nome" maxlength="40" placeholder="Track Caixa"></label>
  <div class="dupla"><label>Valor por mês<input name="valor" inputmode="decimal" placeholder="300"></label>
  <label>Dia do vencimento<input name="dia" inputmode="numeric" placeholder="28"></label></div>
  <label>Primeiro mês do caixa<input name="inicio" type="month" value="${d.getFullYear()}-${dois(d.getMonth() + 1)}"></label>
  <label>Pessoas, na ordem do sorteio<span class="suave">Uma por linha. A primeira pega no primeiro mês. Quem tem duas cotas entra duas vezes (Ana 1, Ana 2).</span>
  <textarea name="pessoas" rows="8" placeholder="Ana&#10;Bruno&#10;Carla"></textarea></label>
  <label class="check" id="passado" hidden><input type="checkbox" name="passado" checked><span>Os meses que já passaram estão todos pagos</span></label>
  <p class="erro" role="alert" hidden></p>
  <div class="acoes"><button class="forte cheio">Criar caixa</button><button type="button" class="cheio" data-a="importar">Restaurar um backup</button></div>
  <label>Recebeu o link de um caixa pronto?<span class="suave">Cole o link inteiro aqui.</span><input name="link" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  <div class="acoes"><button type="button" class="cheio" data-a="abrirLink">Abrir caixa pronto</button></div>
  <p class="suave secao">Os dados ficam só neste aparelho.</p></form>`;
}
function lerValor(s) {
  s = String(s).replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
function conferir(valor, dia, inicio, nomes) {
  if (!(valor > 0)) return "Informe o valor por mês, por exemplo 300.";
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) return "O dia do vencimento vai de 1 a 31.";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(inicio)) return "Informe o primeiro mês no formato 2026-12.";
  if (nomes.length < 2) return "Coloque pelo menos duas pessoas.";
  if (nomes.some((n) => !n)) return "Tem uma pessoa sem nome.";
  const vistos = new Set();
  for (const n of nomes) {
    if (vistos.has(n.toLowerCase())) return `"${n}" aparece duas vezes. Diferencie, por exemplo ${n} 1 e ${n} 2.`;
    vistos.add(n.toLowerCase());
  }
  return "";
}
function mostrarErro(form, msg) { const e = $(".erro", form); e.textContent = msg; e.hidden = !msg; if (msg) e.scrollIntoView({ block: "center" }); }

function criar(f) {
  const nomes = f.pessoas.value.split("\n").map((l) => l.replace(/^\s*(\d+\s*[.)ºª°\-–:]+|[-•*])\s*/, "").trim().slice(0, 40)).filter(Boolean);
  const valor = lerValor(f.valor.value), dia = Number(f.dia.value || NaN), inicio = f.inicio.value;
  const erro = conferir(valor, dia, inicio, nomes);
  if (erro) return mostrarErro(f, erro);
  caixa = { v: 1, nome: f.nome.value.trim() || "Track Caixa", valor, dia, inicio, pessoas: nomes.map((nome) => ({ id: novoId(), nome })), pagos: {} };
  if (f.passado.checked) {
    const ate = Math.min(indiceHoje(), total());
    for (let k = 0; k < ate; k++) for (const p of caixa.pessoas) if (quemPega(k).id !== p.id) caixa.pagos[p.id + "|" + k] = "";
  }
  if (salvar()) navigator.storage?.persist?.();
  aba = "mes"; mesVisto = null; desenhar(); scrollTo(0, 0);
}

/* ---------- pagamentos ---------- */
function marcar(id, k, pago, data = hojeISO()) {
  const p = caixa.pessoas.find((x) => x.id === id), ch = id + "|" + k, antes = caixa.pagos[ch];
  if (pago) caixa.pagos[ch] = data; else delete caixa.pagos[ch];
  salvar(); desenhar();
  return { p, antes };
}
function marcarComAviso(id, k, pago) {
  const { p, antes } = marcar(id, k, pago);
  avisar(`${p.nome}, ${nomeMes(k)}: ${pago ? "pago" : "não pago"}`, "Desfazer", () => marcar(id, k, !pago, antes));
}
let relogio;
function avisar(txt, botao, fn) {
  const a = $("#aviso"); clearTimeout(relogio);
  const s = document.createElement("span"); s.textContent = txt; a.replaceChildren(s);
  if (botao) { const b = document.createElement("button"); b.textContent = botao; b.onclick = () => { a.classList.remove("on"); fn(); }; a.append(b); }
  // Dentro da folha aberta, senão o aviso fica atrás dela.
  ($("#folha").open ? $("#folha") : document.body).append(a);
  a.classList.add("on"); relogio = setTimeout(() => a.classList.remove("on"), 6000);
}

/* ---------- ajustes ---------- */
function abrirFolha(html) {
  const f = $("#folha"); document.body.append($("#aviso"));
  f.innerHTML = html; if (!f.open) f.showModal();
}
function fechar() { document.body.append($("#aviso")); $("#folha").close(); }
function abrirAjustes() {
  rascunho = { nome: caixa.nome, valor: String(caixa.valor).replace(".", ","), dia: caixa.dia, inicio: caixa.inicio, pessoas: caixa.pessoas.map((p) => ({ ...p })) };
  folhaAjustes();
}
function folhaAjustes() {
  const r = rascunho, y = $("#folha").scrollTop, [, m0] = r.inicio.split("-").map(Number);
  abrirFolha(`<form id="ajustes" novalidate><div class="linha"><h2>Ajustes</h2><button type="button" data-a="fechar">Fechar</button></div>
  <label>Nome do caixa<input name="nome" maxlength="40" value="${esc(r.nome)}"></label>
  <div class="dupla"><label>Valor por mês<input name="valor" inputmode="decimal" value="${esc(r.valor)}"></label>
  <label>Dia do vencimento<input name="dia" inputmode="numeric" value="${esc(r.dia)}"></label></div>
  <label>Primeiro mês do caixa<input name="inicio" type="month" value="${esc(r.inicio)}"></label>
  <h2 class="secao">Ordem do sorteio</h2>
  ${r.pessoas.map((p, i) => `<div class="pessoa"><span class="suave">${m0 ? maiuscula(MESES[(m0 - 1 + i) % 12].slice(0, 3)) : i + 1}</span>
    <input data-nome="${i}" maxlength="40" value="${esc(p.nome)}" aria-label="Pessoa ${i + 1}">
    <button type="button" data-a="subir" data-i="${i}" aria-label="Subir ${esc(p.nome)}" ${i ? "" : "disabled"}>↑</button>
    <button type="button" data-a="descer" data-i="${i}" aria-label="Descer ${esc(p.nome)}" ${i < r.pessoas.length - 1 ? "" : "disabled"}>↓</button>
    <button type="button" class="perigo" data-a="tirar" data-i="${i}" aria-label="Tirar ${esc(p.nome)}">✕</button></div>`).join("")}
  <div class="acoes"><button type="button" data-a="incluir">Incluir pessoa</button></div>
  <p class="erro" role="alert" hidden></p>
  <div class="acoes"><button class="forte cheio">Salvar ajustes</button></div>
  <h2 class="secao">Backup</h2><p class="suave">Os dados ficam só neste aparelho. Guarde uma cópia de vez em quando.</p>
  <div class="acoes"><button type="button" data-a="exportar">Baixar backup</button><button type="button" data-a="importar">Restaurar backup</button>
  <button type="button" class="perigo" data-a="apagar">Apagar este caixa</button></div>
  <p class="suave secao">Versão ${VERSAO}</p></form>`);
  $("#folha").scrollTop = y;
}
function lerRascunho() {
  const f = $("#ajustes");
  for (const c of ["nome", "valor", "dia", "inicio"]) rascunho[c] = f[c].value;
  f.querySelectorAll("[data-nome]").forEach((i) => { rascunho.pessoas[+i.dataset.nome].nome = i.value; });
}
function salvarAjustes() {
  lerRascunho();
  const r = rascunho, f = $("#ajustes");
  const pessoas = r.pessoas.map((p) => ({ id: p.id, nome: p.nome.trim() }));
  const valor = lerValor(r.valor), dia = Number(r.dia || NaN), erro = conferir(valor, dia, r.inicio, pessoas.map((p) => p.nome));
  if (erro) return mostrarErro(f, erro);
  const ficam = new Set(pessoas.map((p) => p.id)), saem = caixa.pessoas.filter((p) => !ficam.has(p.id));
  if (saem.length && !confirm(`Tirar ${saem.map((p) => p.nome).join(", ")}? Os pagamentos de quem sai são apagados e o caixa fica com ${pessoas.length} meses.`)) return;
  const pagos = { ...caixa.pagos };
  // Se a ordem mudou num mês que já passou, quem pegava antes continua quitado nele.
  for (let k = 0; k < Math.min(indiceHoje(), caixa.pessoas.length, pessoas.length); k++) {
    const velho = caixa.pessoas[k].id;
    if (velho !== pessoas[k].id && !((velho + "|" + k) in pagos)) pagos[velho + "|" + k] = "";
  }
  caixa = validar({ nome: r.nome, valor, dia, inicio: r.inicio, pessoas, pagos });
  const ok = salvar(); mesVisto = null; fechar(); desenhar(); if (ok) avisar("Ajustes salvos");
}
function baixar(blob, nome) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
async function importar(arq) {
  let d = null;
  try { d = validar(JSON.parse(await arq.text())); } catch { /* cai no aviso abaixo */ }
  if (!d) return avisar("Esse arquivo não é um backup do caixa.");
  if (caixa && !confirm(`Trocar o caixa atual por "${d.nome}", com ${d.pessoas.length} pessoas?`)) return;
  caixa = d; const ok = salvar(); mesVisto = null; if ($("#folha").open) fechar(); desenhar(); if (ok) avisar("Backup restaurado");
}

/* ---------- compartilhar ---------- */
const listaMeses = (ms) => ms.map(curto).join(", ");
function texto(k) {
  const r = resumo(k), l = [`*${caixa.nome}: ${nomeMes(k)}*`, `💰 Quem pega: ${quemPega(k).nome} (${reais(caixa.valor * total())})`, `📅 ${prazo(k)}`, "",
    `✅ Pagaram (${r.pagaram.length}): ${r.pagaram.map((p) => p.nome).join(", ")}`, ""];
  if (r.devem.length) l.push(`❌ Falta pagar (${r.devem.length}):`, ...r.devem.map(({ p, meses }) => `• ${p.nome}: ${reais(meses.length * caixa.valor)} (${meses.map((i) => `${curto(i)} para ${quemPega(i).nome}`).join(", ")})`));
  else l.push("🎉 Ninguém deve nada!");
  if (k + 1 < total()) l.push("", `➡️ Próximo: ${quemPega(k + 1).nome}, ${diaMes(vencimento(k + 1))}`);
  return l.join("\n");
}
const FONTE = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
function pincel(larg, alt) {
  const cv = document.createElement("canvas"); cv.width = larg; cv.height = alt;
  const g = cv.getContext("2d"); g.fillStyle = "#F3F5F0"; g.fillRect(0, 0, larg, alt); g.textBaseline = "alphabetic";
  const t = (s, x, y, tam, cor, { peso = 400, max = 9999, al = "left" } = {}) => {
    g.font = `${peso} ${tam}px ${FONTE}`; g.fillStyle = cor; g.textAlign = al; s = String(s);
    if (g.measureText(s).width > max) { while (s && g.measureText(s + "…").width > max) s = s.slice(0, -1); s += "…"; }
    g.fillText(s, x, y);
  };
  const cx = (x, y, w, h, cor) => { g.fillStyle = cor; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 24) : g.rect(x, y, w, h); g.fill(); };
  return { cv, g, t, cx };
}
function imagemMes(k) {
  const r = resumo(k), W = 1080, passoP = 58, passoD = 92, y0 = 560;
  const corpo = Math.max(r.pagaram.length * passoP, r.devem.length * passoD, 70) + 100;
  const prox = k + 1 < total(), H = y0 + corpo + (prox ? 130 : 50), { cv, g, t, cx } = pincel(W, H);
  g.fillStyle = "#14503C"; g.fillRect(0, 0, W, 190);
  t(caixa.nome, 56, 88, 54, "#fff", { peso: 700, max: W - 112 });
  t(`${maiuscula(nomeMes(k))} de ${vencimento(k).getFullYear()}, mês ${k + 1} de ${total()}`, 56, 144, 34, "#CFE3D8");
  cx(40, 222, W - 80, 290, "#fff");
  t("Quem pega", 80, 280, 32, "#56645C");
  t(quemPega(k).nome, 80, 362, 76, "#17231D", { peso: 700, max: 570 });
  t(reais(caixa.valor * total()), W - 80, 358, 56, "#1B6B43", { peso: 700, al: "right", max: 340 });
  t(prazo(k), 80, 428, 36, "#17231D", { peso: 600 });
  cx(80, 462, W - 160, 16, "#DCE2DA"); g.save(); g.beginPath(); g.rect(80, 462, (W - 160) * r.pagaram.length / total(), 16); g.clip(); cx(80, 462, W - 160, 16, "#1B6B43"); g.restore();
  cx(40, y0 - 20, 480, corpo, "#fff"); cx(560, y0 - 20, 480, corpo, "#fff");
  t(`Pagaram (${r.pagaram.length})`, 76, y0 + 42, 36, "#1B6B43", { peso: 700 });
  t(`Falta pagar (${r.devem.length})`, 596, y0 + 42, 36, "#A3261C", { peso: 700 });
  r.pagaram.forEach((p, i) => { t("✓", 76, y0 + 104 + i * passoP, 34, "#1B6B43", { peso: 700 }); t(p.nome, 120, y0 + 104 + i * passoP, 34, "#17231D", { max: 370 }); });
  r.devem.forEach(({ p, meses }, i) => {
    const y = y0 + 104 + i * passoD, cor = meses.some(atrasado) ? "#A3261C" : "#7A4B00";
    t(p.nome, 596, y, 34, "#17231D", { peso: 600, max: 230 }); t(reais(meses.length * caixa.valor), 1010, y, 34, cor, { peso: 700, al: "right", max: 170 });
    t("deve a " + [...new Set(meses.map((m) => quemPega(m).nome))].join(", ") + ` (${listaMeses(meses)})`, 596, y + 34, 25, "#56645C", { max: 414 });
  });
  if (!r.devem.length) t("Ninguém. Tudo pago!", 596, y0 + 104, 34, "#17231D");
  if (prox) t(`Próximo a pegar: ${quemPega(k + 1).nome}, ${diaMes(vencimento(k + 1))}`, 56, H - 54, 34, "#17231D", { peso: 600, max: W - 112 });
  return cv;
}
function imagemCaderno() {
  const n = total(), c = mesAtual(), nomeW = 260, cel = Math.max(110, Math.floor(740 / n)), W = 80 + nomeW + cel * n, lin = 66, y0 = 210;
  const H = y0 + 110 + lin * n + 110, { cv, g, t, cx } = pincel(W, H);
  g.fillStyle = "#14503C"; g.fillRect(0, 0, W, 170);
  t(caixa.nome, 48, 80, 50, "#fff", { peso: 700, max: W - 96 });
  t(`${reais(caixa.valor)} por mês, vence dia ${caixa.dia}. Situação em ${diaMes(hoje())}`, 48, 132, 30, "#CFE3D8", { max: W - 96 });
  cx(40, y0 - 14, W - 80, 110 + lin * n + 14, "#fff");
  t("Quem pega", 64, y0 + 72, 26, "#56645C");
  for (let k = 0; k < n; k++) {
    const x = 40 + nomeW + k * cel;
    if (k === c) { g.fillStyle = "#EDF4EE"; g.fillRect(x, y0 - 14, cel, 110 + lin * n); }
    t(`${maiuscula(curto(k))}/${String(vencimento(k).getFullYear()).slice(2)}`, x + cel / 2, y0 + 34, 28, "#17231D", { peso: 700, al: "center" });
    t(quemPega(k).nome, x + cel / 2, y0 + 72, 24, "#56645C", { al: "center", max: cel - 10 });
  }
  caixa.pessoas.forEach((p, i) => {
    const y = y0 + 96 + i * lin; g.fillStyle = "#DCE2DA"; g.fillRect(40, y, W - 80, 2);
    t(p.nome, 64, y + 44, 30, "#17231D", { peso: 600, max: nomeW - 34 });
    for (let k = 0; k < n; k++) {
      const x = 40 + nomeW + k * cel, meio = x + cel / 2;
      if (quemPega(k).id === p.id) t("pega", meio, y + 43, 26, "#14503C", { peso: 700, al: "center" });
      else if (pagou(p, k)) t("✓", meio, y + 45, 34, "#1B6B43", { peso: 700, al: "center" });
      else if (atrasado(k)) { g.fillStyle = "#FBE0DC"; g.fillRect(x, y + 2, cel, lin - 2); t("✕", meio, y + 45, 32, "#A3261C", { peso: 700, al: "center" }); }
      else if (k <= c) { g.fillStyle = "#FCEBC8"; g.fillRect(x, y + 2, cel, lin - 2); t("falta", meio, y + 43, 26, "#7A4B00", { peso: 600, al: "center" }); }
      else t("·", meio, y + 43, 30, "#8A958E", { al: "center" });
    }
  });
  t(`Em aberto até ${nomeMes(mesAtual())}: ${reais(resumo(mesAtual()).aberto)}`, 56, H - 40, 34, "#17231D", { peso: 700 });
  return cv;
}
async function abrirCompartilhar() {
  const k = aba === "mes" ? mesNaTela() : mesAtual(), cv = aba === "mes" ? imagemMes(k) : imagemCaderno();
  const blob = await new Promise((ok) => cv.toBlob(ok, "image/png"));
  if (!blob) return avisar("Não consegui gerar a imagem. Tente de novo.");
  if (compart) URL.revokeObjectURL(compart.url);
  const arq = new File([blob], `caixa-${curto(k).replace("ç", "c")}-${vencimento(k).getFullYear()}.png`, { type: "image/png" });
  const podeImg = !!navigator.canShare?.({ files: [arq] });
  compart = { arq, texto: texto(k), url: URL.createObjectURL(blob) };
  abrirFolha(`<div class="linha"><h2>Mandar no grupo</h2><button data-a="fechar">Fechar</button></div>
  <img class="previa" src="${compart.url}" alt="Prévia da imagem com quem pagou e quem falta pagar">
  <div class="acoes">${podeImg ? `<button class="forte cheio" data-a="mandarImagem">Mandar imagem</button>` : ""}
  ${navigator.share ? `<button class="cheio" data-a="mandarTexto">Mandar como texto</button>` : ""}
  <button class="${podeImg ? "" : "forte "}cheio" data-a="baixarImagem">Baixar imagem</button>
  <button class="cheio" data-a="copiarTexto">Copiar texto</button></div>`);
}
async function compartilhar(dados) {
  try { await navigator.share(dados); fechar(); }
  catch (e) { if (e.name !== "AbortError") avisar("Não deu pra compartilhar. Baixe a imagem ou copie o texto."); }
}

/* ---------- toques ---------- */
const acoes = {
  aba: (d) => { aba = d.v; mesVisto = null; desenhar(); scrollTo(0, 0); },
  mes: (d) => { mesVisto = +d.v === mesAtual() ? null : +d.v; desenhar(); },
  pagar: (d) => marcarComAviso(d.p, +d.k, true),
  desfazer: (d) => marcarComAviso(d.p, +d.k, false),
  alternar: (d) => marcarComAviso(d.p, +d.k, !((d.p + "|" + d.k) in caixa.pagos)),
  ajustes: abrirAjustes, fechar, compartilhar: abrirCompartilhar,
  subir: (d) => mover(+d.i, -1), descer: (d) => mover(+d.i, 1),
  tirar: (d) => { lerRascunho(); rascunho.pessoas.splice(+d.i, 1); folhaAjustes(); },
  incluir: () => { lerRascunho(); rascunho.pessoas.push({ id: novoId(), nome: "" }); folhaAjustes(); [...document.querySelectorAll(".pessoa input")].pop().focus(); },
  exportar: () => { baixar(new Blob([JSON.stringify(caixa, null, 2)], { type: "application/json" }), `backup-caixa-${hojeISO()}.json`); avisar("Backup baixado"); },
  abrirLink: () => abrirPronto($("#inicio").link.value.trim()),
  importar: () => $("#arquivo").click(),
  apagar: () => {
    if (!confirm(`Apagar "${caixa.nome}" e todos os pagamentos deste aparelho? Sem backup, não dá pra recuperar.`)) return;
    localStorage.removeItem(CHAVE); caixa = null; fechar(); desenhar();
  },
  mandarImagem: () => compartilhar({ files: [compart.arq] }),
  mandarTexto: () => compartilhar({ text: compart.texto }),
  baixarImagem: () => { baixar(compart.arq, compart.arq.name); avisar("Imagem baixada"); },
  copiarTexto: async () => { try { await navigator.clipboard.writeText(compart.texto); avisar("Texto copiado"); } catch { avisar("Não consegui copiar o texto."); } },
};
function mover(i, d) { lerRascunho(); const l = rascunho.pessoas; [l[i], l[i + d]] = [l[i + d], l[i]]; folhaAjustes(); }

document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b) acoes[b.dataset.a](b.dataset); });
document.addEventListener("submit", (e) => { e.preventDefault(); e.target.id === "inicio" ? criar(e.target) : salvarAjustes(); });
document.addEventListener("input", (e) => {
  const f = e.target.form; if (!f) return;
  const er = $(".erro", f); if (er) er.hidden = true;
  if (f.id === "inicio") $("#passado").hidden = !(/^\d{4}-\d\d$/.test(f.inicio.value) && indiceHoje(f.inicio.value) > 0);
});
$("#arquivo").addEventListener("change", (e) => { const a = e.target.files[0]; e.target.value = ""; if (a) importar(a); });
// Vira o mês ou o prazo com o app aberto em segundo plano.
document.addEventListener("visibilitychange", () => { if (!document.hidden && caixa && !$("#folha").open) desenhar(); });
/* ---------- caixa pronto ----------
   O pronto.json fica cifrado no site; a chave vem depois do # no link, parte que o navegador não envia pra servidor. */
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function abrirPronto(link) {
  const chave = (/(?:#abrir=|^)([\w-]{43})$/.exec(link) || [])[1];
  if (!chave) return avisar("Esse link está incompleto. Copie ele inteiro de novo.");
  let res;
  try { res = await fetch("pronto.json"); if (!res.ok) throw 0; } catch { return avisar("Não consegui baixar o caixa. Confira a internet e tente de novo."); }
  let d = null;
  try {
    const { iv, dados } = await res.json();
    const k = await crypto.subtle.importKey("raw", bytes(chave), "AES-GCM", false, ["decrypt"]);
    d = validar(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, k, bytes(dados)))));
  } catch { /* chave errada: cai no aviso abaixo */ }
  if (!d) return avisar("Esse link não abre este caixa. Peça o link de novo.");
  if (caixa) return; // nunca passa por cima de um caixa que já está em uso
  caixa = d; if (salvar()) navigator.storage?.persist?.();
  aba = "mes"; mesVisto = null; desenhar(); scrollTo(0, 0);
}
function peloEndereco() {
  if (!location.hash.startsWith("#abrir=")) return;
  // No iPhone o app da tela inicial tem dados separados: sem o manifesto ele guarda este endereço, com a chave.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) $("link[rel=manifest]")?.remove();
  if (!caixa) abrirPronto(location.hash);
}
addEventListener("hashchange", peloEndereco);
desenhar(); peloEndereco();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
