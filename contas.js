/* Edição 2027: contas, cópias de segurança e entrada dos alunos. Usa seguro.js; é usado por edicao.js. */
(function () {
  'use strict';
  var K = 'escada27:', B = 'escada-copia-2027', BT = 'escada-copia-total-2027', DONOS = ['ownerId', 'certDono'];
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* Área do Atleta: o código da prova só é pedido a quem não vem do link nem entrou antes neste dispositivo. */
  var campo = document.getElementById('campo-prova');
  if (campo) {
    var ci = campo.querySelector('input'), cp = new URLSearchParams(location.search).get('p');
    var outra = document.createElement('button'); outra.type = 'button'; outra.className = 'text-button'; outra.textContent = 'Entrar noutra prova';
    var mostrar = function (s) { campo.hidden = !s; ci.required = s; outra.hidden = s; };
    outra.onclick = function () { mostrar(true); ci.focus(); };
    campo.closest('form').append(outra); if (cp) ci.defaultValue = cp; mostrar(!cp && !provaGuardada());
  }
  if (!document.getElementById('admin-login')) return;

  var provasDe = function (provas) { return Object.keys(provas || {}); };

  /* ---------- Cópia dos dados ---------- */
  async function recolher(dono, row, codigos) {
    var col = db.collection('alunos'), docs = new Map(), fotos = [];
    for (var c of DONOS) (await col.where(c, '==', dono).get()).docs.forEach(function (d) { docs.set(d.id, d.data()); });
    for (var p of provasDe(row.provas)) (await Seguro.fotos(dono, p).get()).docs.forEach(function (d) { fotos.push({ prova: p, id: d.id, dados: d.data() }); });
    var acessos = (await db.collection('acessos').where('ownerId', '==', dono).get()).docs.map(function (d) { return { id: d.id, dados: d.data() }; });
    var cods = codigos ? (await db.collection('codigos').where('ownerId', '==', dono).get()).docs.map(function (d) { return { id: d.id, dados: d.data() }; }) : undefined;
    return { tipo: B, formato: 2, versao: window.ESCADA_NOVIDADES[0].versao, data: new Date().toISOString(), conta: dono, utilizador: row.username, provas: row.provas || {}, documentos: Array.from(docs, function (x) { return { id: x[0], dados: x[1] }; }), fotos: fotos, acessos: acessos, codigos: cods };
  }
  function gravarFicheiro(nome, dados) { var l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([JSON.stringify(dados)], { type: 'application/json' })); l.download = nome + '-' + today() + '.json'; l.click(); setTimeout(function () { URL.revokeObjectURL(l.href); }, 6e4); }
  async function descarregar() {
    var a = await fbAccount(), copia = await recolher(a.profile.uid, a.row); gravarFicheiro('torneio-escada-copia', copia);
    try { localStorage.setItem(K + 'copia', new Date().toISOString()); } catch (e) {} return copia.documentos.length;
  }
  /* Só a conta de administrador (as regras da base recusam a leitura a qualquer outra). Se uma conta falhar, não grava nada. */
  async function descarregarTotal(nome) {
    await fbAccount(true); var s = await db.collection('administradores').get({ source: 'server' }), contas = [];
    for (var d of s.docs) if (!d.data().deleted) contas.push(await recolher(d.id, d.data()));
    gravarFicheiro(nome || 'torneio-escada-copia-total', { tipo: BT, formato: 1, versao: window.ESCADA_NOVIDADES[0].versao, data: new Date().toISOString(), contas: contas });
    try { localStorage.setItem(K + 'copia-total', new Date().toISOString()); } catch (e) {} return contas.length;
  }
  /* Devolve a conta escolhida, 'todas' ou null. Para repor todas é preciso escrever REPOR. */
  function escolherConta(total) {
    return new Promise(function (ok) {
      var d = document.createElement('dialog'), r = null; d.className = 'ed-condicoes';
      d.innerHTML = '<form class="form-body"><h2>Repor cópia total</h2><p>Cópia de ' + new Date(total.data).toLocaleString('pt-PT') + '. Se escolheres uma conta, as outras não mudam.</p><label class="field"><span>Conta</span><select required><option value="">Escolher…</option>' + total.contas.map(function (c, i) { return '<option value="' + i + '">' + esc(Seguro.nomeConta(c.utilizador)) + ' (' + provasDe(c.provas).length + (provasDe(c.provas).length === 1 ? ' prova' : ' provas') + ')</option>'; }).join('') + '<option value="todas">Todas as contas (' + total.contas.length + ')</option></select></label><label class="field" hidden><span>Os dados atuais destas contas são substituídos pelos do ficheiro. Para continuar, escreve REPOR</span><input type="text" autocomplete="off" pattern="REPOR" title="Escreve REPOR"></label><div class="actions"><button type="submit">Continuar</button><button type="button" class="secondary">Cancelar</button></div></form>';
      var sel = d.querySelector('select'), pal = d.querySelector('input'); sel.onchange = function () { var t = sel.value === 'todas'; pal.closest('label').hidden = !t; pal.required = t; };
      d.querySelector('.secondary').onclick = function () { d.close(); }; d.onclose = function () { d.remove(); ok(r); };
      d.querySelector('form').onsubmit = function (ev) { ev.preventDefault(); r = sel.value === 'todas' ? 'todas' : total.contas[+sel.value]; d.close(); }; document.body.append(d); d.showModal();
    });
  }
  async function repor(ficheiro) {
    var c; try { c = JSON.parse(await ficheiro.text()); } catch (e) { throw new Error('O ficheiro não é uma cópia do Torneio Escada.'); }
    var a = await fbAccount(), adm = a.profile.role === 'admin';
    if (c && c.tipo === BT) {
      if (!adm) throw new Error('Esta é uma cópia de todas as contas. Só o administrador a pode usar.');
      if (c.formato !== 1 || !Array.isArray(c.contas)) throw new Error('Esta cópia total não pode ser reposta nesta versão.');
      var total = c; c = await escolherConta(c); if (!c) return false;
      if (c === 'todas') return reporTodas(total);
    }
    confirmarCopia(c);
    var dono = c.conta, alvo = a;
    if (dono !== a.profile.uid) {
      if (!adm) throw new Error('Esta cópia é da conta «' + Seguro.nomeConta(c.utilizador) + '». Entra com essa conta para a repor.');
      var ref = db.collection('administradores').doc(String(dono)), s = await ref.get({ source: 'server' });
      if (!s.exists || s.data().deleted || s.data().deleting) throw new Error('A conta «' + Seguro.nomeConta(c.utilizador) + '» já não existe. A cópia não foi reposta.');
      alvo = { ref: ref, row: s.data() };
    }
    var deOutro = alvo !== a;
    if (!confirm((deOutro ? 'Repor a conta «' + Seguro.nomeConta(alvo.row.username) + '» com a cópia de ' : 'Repor a cópia de ') + new Date(c.data).toLocaleString('pt-PT') + '?\n\nAs provas ' + (deOutro ? 'desse cliente' : 'desta conta') + ' voltam ao que eram nessa data. As alterações feitas depois perdem-se.' + (deOutro ? '\n\nAs outras contas não mudam. Antes de repor, é descarregada uma cópia do estado atual dessa conta.' : ''))) return false;
    if (deOutro) gravarFicheiro('torneio-escada-antes-de-repor', await recolher(dono, alvo.row));
    await escrever(dono, alvo, c); return true;
  }
  function confirmarCopia(c) {
    if (!c || c.tipo !== B || !c.provas || !Array.isArray(c.documentos)) throw new Error('O ficheiro não é uma cópia do Torneio Escada 2027.');
    if (c.formato !== 2 || !Array.isArray(c.fotos) || !Array.isArray(c.acessos)) throw new Error('Esta cópia é de uma versão anterior e não pode ser reposta aqui.');
    var dono = c.conta;
    if (c.documentos.concat(c.acessos, c.codigos || []).some(function (d) { return !d.id || !d.dados || (d.dados.ownerId || d.dados.certDono) !== dono; }) || c.fotos.some(function (f) { return !f.id || !f.dados || !c.provas[f.prova]; })) throw new Error('A cópia tem dados de outra conta e não foi reposta.');
  }
  /* Todas as contas do ficheiro. As criadas depois da cópia não mudam. Antes, descarrega uma cópia total do estado atual. */
  async function reporTodas(total) {
    total.contas.forEach(confirmarCopia); await descarregarTotal('torneio-escada-antes-de-repor'); var faltam = [];
    for (var c of total.contas) {
      var ref = db.collection('administradores').doc(String(c.conta)), s = await ref.get({ source: 'server' });
      if (!s.exists || s.data().deleted || s.data().deleting) { faltam.push(Seguro.nomeConta(c.utilizador)); continue; }
      await escrever(c.conta, { ref: ref, row: s.data() }, c);
    }
    if (faltam.length) alert('Estas contas já não existem e não foram repostas: ' + faltam.join(', ') + '.');
    return true;
  }
  /* Passa provas, alunos e licença para outra conta do mesmo cliente. A conta antiga fica vazia, com o código da nova. */
  async function passarDados(de, para) {
    await fbAccount(true); var col = db.collection('administradores'), a = (await col.doc(de).get({ source: 'server' })).data(), b = (await col.doc(para).get({ source: 'server' })).data();
    if (!a || !b || a.deleted || b.deleted || a.deleting || b.deleting) throw new Error('Uma das contas já não existe.');
    if (provasDe(b.provas).length) throw new Error('A conta «' + Seguro.nomeConta(b.username) + '» já tem provas. Escolhe uma conta vazia.');
    if (!confirm('Passar as provas e a licença de «' + Seguro.nomeConta(a.username) + '» para «' + Seguro.nomeConta(b.username) + '»?\n\nA conta antiga fica vazia. Antes, é descarregada uma cópia dela. O código dos alunos continua o mesmo, mas os links dos resultados mudam.')) return false;
    var copia = await recolher(de, a, true); gravarFicheiro('torneio-escada-antes-de-passar', copia);
    var antigos = await existentesDe(de, a), nova = JSON.parse(JSON.stringify(copia).split(de).join(para));
    var escritos = await escrever(para, { ref: col.doc(para), row: b }, nova);
    await db.runTransaction(async function (tx) {
      var A = (await tx.get(col.doc(de))).data(), P = (await tx.get(col.doc(para))).data();
      tx.update(col.doc(para), { raiz: A.raiz || de, licenca: A.licenca || {} }); tx.update(col.doc(de), { raiz: P.raiz || para, licenca: P.licenca || {}, provas: {} });
    });
    await Seguro.apagarTodos(antigos.filter(function (d) { return !escritos.has(d.ref.path); }).map(function (d) { return d.ref; })); return true;
  }
  async function existentesDe(dono, row, outras) {
    var l = []; for (var n of DONOS) l = l.concat((await db.collection('alunos').where(n, '==', dono).get()).docs);
    l = l.concat((await db.collection('acessos').where('ownerId', '==', dono).get()).docs);
    for (var p of new Set(provasDe(row.provas).concat(outras || []))) l = l.concat((await Seguro.fotos(dono, p).get()).docs, (await Seguro.membros(dono, p).get()).docs);
    return l;
  }
  /* Põe a conta igual à cópia. Devolve os caminhos escritos. */
  async function escrever(dono, alvo, c) {
    var col = db.collection('alunos'), ac = db.collection('acessos'), v = Date.now(), por = [], manter = new Set(), existentes = await existentesDe(dono, alvo.row, provasDe(c.provas));
    var juntar = function (ref, dados) { por.push([ref, dados]); manter.add(ref.path); };
    /* Versão nova em todas as provas, para os outros ecrãs abertos não gravarem por cima. */
    Object.values(c.provas).forEach(function (p) { if (p) p.version = v; });
    c.documentos.forEach(function (d) {
      if (d.dados.tipo === 'torneio') d.dados.version = v; juntar(col.doc(d.id), d.dados);
      if (d.dados.uid && d.dados.status !== 'disqualified') juntar(Seguro.membros(dono, d.dados.provaId).doc(d.dados.uid), { playerId: d.id });
    });
    c.acessos.forEach(function (d) { juntar(ac.doc(d.id), d.dados); });
    (c.codigos || []).forEach(function (d) { juntar(db.collection('codigos').doc(d.id), d.dados); });
    c.fotos.forEach(function (f) { juntar(Seguro.fotos(dono, f.prova).doc(f.id), f.dados); });
    for (var i = 0; i < por.length; i += 60) { var lote = db.batch(); por.slice(i, i + 60).forEach(function (o) { lote.set(o[0], o[1]); }); await lote.commit(); }
    await Seguro.apagarTodos(existentes.filter(function (d) { return !manter.has(d.ref.path); }).map(function (d) { return d.ref; }));
    await alvo.ref.update({ provas: c.provas }); return manter;
  }

  /* ---------- Código e link para os alunos ---------- */
  async function pintarEntrada() {
    if (!document.getElementById('ed-entrada') || !selectedTournament) return;
    try {
      var t = fbTournamentTarget(selectedTournament, profile.uid), c = await Seguro.codigoProva(t.ownerId, t.provaId), el = document.getElementById('ed-entrada'); if (!el) return;
      var web = window.ESCADA_WEB || (/^https?:$/.test(location.protocol) && location.hostname !== 'app.escada.invalid' ? location.href : '');
      var link = web ? new URL('aluno1.html?p=' + c, web).href : '';
      el.innerHTML = '<div><strong>Entrada dos alunos</strong><p class="muted">Código da prova: <output>' + c.slice(0, 4) + ' ' + c.slice(4) + '</output>' + (link ? '. O link já leva o código.' : '. Os alunos escrevem-no uma vez na Área do Atleta.') + '</p></div>' + (link ? '<button type="button" class="secondary" data-ed="link-alunos" data-link="' + esc(link) + '">Copiar link</button>' : '');
    } catch (e) { var x = document.getElementById('ed-entrada'); if (x) x.innerHTML = '<p class="muted">Não foi possível obter o código da prova. ' + esc(e.message) + '</p>'; }
  }

  /* ---------- Endereços de acesso, no início da Visão geral ---------- */
  var ultimos = {};
  function linhaEndereco(nome, url, nota) { return '<div class="ed-endereco"><div><strong>' + nome + '</strong><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url.replace(/^https?:\/\//, '')) + '</a>' + (nota ? '<small class="muted">' + nota + '</small>' : '') + '</div><span><button type="button" class="secondary" data-ed="qr" data-nome="' + esc(nome) + '" data-link="' + esc(url) + '">QR</button><button type="button" class="secondary" data-ed="copiar-endereco" data-link="' + esc(url) + '">Copiar</button></span></div>'; }
  function geraisHTML() { return linhaEndereco('Gestão', gestaoUrl(), 'Para o organizador, com o seu utilizador e password.') + linhaEndereco('Área do Atleta', new URL('aluno1.html', ESCADA_BASE()).href, 'Os alunos precisam do código da prova, dado pelo professor.') + linhaEndereco('Quadro de classificações', new URL('resultados.html', ESCADA_BASE()).href, 'Pede o utilizador e a password do organizador. O link próprio de cada prova, que abre sem entrar, aparece na Visão geral.'); }
  /* aoFechar: depois de criar a conta, continua para a ativação */
  function mostrarEnderecos(aoFechar) {
    var d = document.createElement('dialog'); d.className = 'ed-condicoes ed-largo';
    d.innerHTML = '<div class="form-body"><h2>' + (aoFechar ? 'Conta criada' : 'Endereços de acesso') + '</h2><p>' + (aoFechar ? 'Guarda estes endereços. Abrem' : 'Abrem') + ' em qualquer equipamento com internet, sem instalar nada.</p>' + geraisHTML() + '<div class="actions"><button type="button">' + (aoFechar ? 'Continuar' : 'Fechar') + '</button></div></div>';
    d.querySelector('.actions button').onclick = function () { d.close(); }; d.onclose = function () { d.remove(); if (aoFechar) aoFechar(); }; document.body.append(d); d.showModal();
  }
  function mostrarQR(nome, url) {
    var q = qrcode(0, 'M'), d = document.createElement('dialog'); q.addData(url); q.make(); d.className = 'ed-condicoes ed-qr';
    d.innerHTML = '<div class="form-body"><h2>' + esc(nome) + '</h2><img alt="QR Code de ' + esc(nome) + '" src="' + q.createDataURL(8, 32) + '"><p class="muted">' + esc(url) + '</p><div class="actions"><button type="button">Fechar</button></div></div>';
    d.querySelector('button').onclick = function () { d.close(); }; d.onclose = function () { d.remove(); }; document.body.append(d); d.showModal();
  }
  function gestaoUrl() { return new URL('.', ESCADA_BASE()).href; }
  async function pintarEnderecos() {
    var k = selectedTournament || '', el = document.getElementById('ed-enderecos'); if (!el || ultimos[k]) return;
    var h = linhaEndereco('Gestão', gestaoUrl(), 'Entra com o teu utilizador e a tua password.');
    if (k) try {
      var t = fbTournamentTarget(k, profile.uid), c = await Seguro.codigoProva(t.ownerId, t.provaId), r = new URL('resultados.html', ESCADA_BASE()); r.searchParams.set('gestor', t.ownerId); r.searchParams.set('prova', t.provaId);
      h += linhaEndereco('Alunos desta prova', new URL('aluno1.html?p=' + c, ESCADA_BASE()).href, 'O link já leva o código da prova: ' + c.slice(0, 4) + ' ' + c.slice(4) + '.') + linhaEndereco('Ecrã de resultados desta prova', r.href, 'Quem tiver este link vê os resultados sem entrar.');
      ultimos[k] = h;
    } catch (e) { h += '<p class="muted">Não foi possível obter os endereços da prova. ' + esc(e.message) + '</p>'; }
    else h += '<p class="muted">Os endereços dos alunos e dos resultados aparecem aqui quando criares a primeira prova.</p>';
    el = document.getElementById('ed-enderecos'); if (el && (selectedTournament || '') === k) el.innerHTML = h;
  }
  function enderecos() { setTimeout(pintarEnderecos); return '<section class="panel space-bottom"><div class="panel-head"><h2>Endereços de acesso</h2></div><div class="ed-enderecos" id="ed-enderecos">' + (ultimos[selectedTournament || ''] || '') + '</div></section>'; }

  /* ---------- Operações sobre contas: passam pelo Authentication, sem guardar passwords ---------- */
  var antigo = fbClient.call;
  async function chamar(n, p) {
    p = p || {};
    if (Seguro.god() && n === 'createTournament') throw new Error('Este acesso não tem provas suas.');
    if (Seguro.god() && n === 'changeOwnPassword') throw new Error('Esta password muda-se no gerador de chaves.');
    if (n === 'changeOwnPassword') { await fbAccount(); await Seguro.mudarPassword(p.currentPassword, p.newPassword); return { ok: true }; }
    if (n === 'createUser') throw new Error('Cada cliente cria a sua própria conta, na página de entrada.');
    if (n === 'updateUser') { var r = await antigo(n, Object.assign({}, p, { password: '' })); if (p.repor) { var u = users.find(function (x) { return x.id === p.id; }); await Seguro.novaPassword(u.username); } return r; }
    if (n === 'deleteTournament') { var al = await fbTarget(String(p.id || selectedTournament || '')); await Seguro.limparProva(al.profile.uid, al.provaId); return antigo(n, p); }
    if (n === 'deleteUser' && p.id !== profile.uid) {
      await fbAccount(true); var s = await db.collection('administradores').doc(p.id).get();
      for (var x of s.exists ? provasDe(s.data().provas) : []) await Seguro.limparProva(p.id, x);
      await db.collection('passwords').doc(p.id).delete();
    }
    return antigo(n, p);
  }
  fbClient.call = chamar;

  document.addEventListener('click', async function (ev) {
    var b = ev.target.closest('[data-ed]'); if (!b) return;
    try {
      if (b.dataset.ed === 'link-alunos') { try { await navigator.clipboard.writeText(b.dataset.link); } catch (e) { prompt('Link para os alunos', b.dataset.link); } b.textContent = 'Copiado'; setTimeout(function () { b.textContent = 'Copiar link'; }, 1800); }
      if (b.dataset.ed === 'qr') mostrarQR(b.dataset.nome, b.dataset.link);
      if (b.dataset.ed === 'enderecos') mostrarEnderecos();
      if (b.dataset.ed === 'copiar-endereco') { try { await navigator.clipboard.writeText(b.dataset.link); b.textContent = 'Copiado'; } catch (e) { prompt('Endereço', b.dataset.link); } setTimeout(function () { b.textContent = 'Copiar'; }, 1800); }
      if (b.dataset.ed === 'copia-total') { b.disabled = true; b.textContent = 'A preparar…'; try { var n = await descarregarTotal(); notice('Cópia total descarregada: ' + n + (n === 1 ? ' conta.' : ' contas.')); render(); } finally { b.disabled = false; b.textContent = 'Descarregar cópia total'; } }
    } catch (e) { notice(e.message, true); }
  });
  window.Contas = { enderecos: enderecos, mostrarEnderecos: mostrarEnderecos, passarDados: passarDados, descarregar: descarregar, repor: repor, entradaAlunos: function () { setTimeout(pintarEntrada); return '<div class="ed-entrada" id="ed-entrada"></div>'; } };
})();
