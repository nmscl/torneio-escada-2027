/* Edição 2027: contas, cópias de segurança e entrada dos alunos. Usa seguro.js; é usado por edicao.js. */
(function () {
  'use strict';
  var K = 'escada27:', B = 'escada-copia-2027', BT = 'escada-copia-total-2027', BO = 'escada-backup-total', DONOS = ['ownerId', 'certDono'];
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* Área do Atleta: entra-se só com o login e o PIN. O código da prova só chega pelo link do professor. */
  var campo = document.getElementById('campo-prova');
  if (campo) { campo.hidden = true; campo.querySelector('input').defaultValue = new URLSearchParams(location.search).get('p') || ''; }
  /* Só aparece se o mesmo login e PIN servirem em mais do que uma prova. */
  window.EscolherProva = function (l) {
    return new Promise(function (ok) {
      var d = document.createElement('dialog'), r = null; d.className = 'ed-condicoes';
      d.innerHTML = '<div class="form-body"><h2>Em que prova queres entrar?</h2><div style="display:grid;gap:8px">' + l.map(function (x, i) { return '<button type="button" class="secondary" data-i="' + i + '">' + esc(x.prova) + ' · ' + esc(x.aluno) + '</button>'; }).join('') + '</div></div>';
      d.querySelectorAll('button').forEach(function (b) { b.onclick = function () { r = +b.dataset.i; d.close(); }; }); d.onclose = function () { d.remove(); ok(r); }; document.body.append(d); d.showModal();
    });
  };
  if (!document.getElementById('admin-login')) return;

  var provasDe = function (provas) { return Object.keys(provas || {}); };

  /* ---------- Cópia dos dados ---------- */
  async function recolher(dono, row, codigos) {
    var col = db.collection('alunos'), docs = new Map(), fotos = [];
    for (var c of DONOS) (await col.where(c, '==', dono).get()).docs.forEach(function (d) { docs.set(d.id, d.data()); });
    for (var p of provasDe(row.provas)) (await Seguro.fotos(dono, p).get()).docs.forEach(function (d) { fotos.push({ prova: p, id: d.id, dados: d.data() }); });
    var acessos = (await db.collection('acessos').where('ownerId', '==', dono).get()).docs.filter(function (d) { return !d.data().grupo; }).map(function (d) { return { id: d.id, dados: d.data() }; });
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
    if (c && c.tipo === BO) return importarOriginal(c);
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
      if (d.dados.tipo === 'torneio') d.dados.version = v; delete d.dados.entrada; juntar(col.doc(d.id), d.dados);
      if (d.dados.uid && d.dados.status !== 'disqualified') juntar(Seguro.membros(dono, d.dados.provaId).doc(d.dados.uid), { playerId: d.id });
    });
    c.acessos.forEach(function (d) { juntar(ac.doc(d.id), d.dados); });
    (c.codigos || []).forEach(function (d) { juntar(db.collection('codigos').doc(d.id), d.dados); });
    c.fotos.forEach(function (f) { juntar(Seguro.fotos(dono, f.prova).doc(f.id), f.dados); });
    for (var i = 0; i < por.length; i += 60) { var lote = db.batch(); por.slice(i, i + 60).forEach(function (o) { lote.set(o[0], o[1]); }); await lote.commit(); }
    await Seguro.apagarTodos(existentes.filter(function (d) { return !manter.has(d.ref.path); }).map(function (d) { return d.ref; }));
    await alvo.ref.update({ provas: c.provas }); await Seguro.indexarConta(dono); return manter;
  }

  /* ---------- Backup da plataforma original (escada-backup-total) ----------
     Junta as provas escolhidas à conta de quem está a trabalhar. Nunca substitui: cada prova, aluno e jogo recebe um identificador novo. */
  function escolherProvas(b, titulos) {
    return new Promise(function (ok) {
      var d = document.createElement('dialog'), r = null; d.className = 'ed-condicoes';
      d.innerHTML = '<form class="form-body"><h2>Trazer provas da plataforma original</h2><p>Backup de ' + esc(new Date(b.criado).toLocaleString('pt-PT')) + '. As provas escolhidas juntam-se às desta conta. As que já cá estão não mudam.</p><div class="ed-provas" style="display:grid;gap:10px;max-height:38vh;overflow:auto">' + b.provas.map(function (p, i) { var ja = titulos.has(p.nome); return '<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" value="' + i + '"' + (ja ? '' : ' checked') + ' style="width:20px;height:20px;min-height:0;flex:none;margin:2px 0 0"><span><strong>' + esc(p.nome) + '</strong><small class="muted" style="display:block">' + esc(p.organizador) + ' · ' + Number(p.alunos) + (Number(p.alunos) === 1 ? ' aluno' : ' alunos') + ' · ' + Number(p.jogos) + (Number(p.jogos) === 1 ? ' jogo' : ' jogos') + (ja ? '. Já tens uma prova com este nome.' : '') + '</small></span></label>'; }).join('') + '</div><p class="ed-erro" role="alert" hidden>Escolhe pelo menos uma prova.</p><div class="actions"><button type="submit">Trazer provas</button><button type="button" class="secondary">Cancelar</button></div></form>';
      d.querySelector('.secondary').onclick = function () { d.close(); }; d.onclose = function () { d.remove(); ok(r); };
      d.querySelector('form').onsubmit = function (ev) { ev.preventDefault(); var l = Array.from(d.querySelectorAll('input:checked'), function (x) { return b.provas[+x.value]; }); if (!l.length) { d.querySelector('.ed-erro').hidden = false; return; } r = l; d.close(); }; document.body.append(d); d.showModal();
    });
  }
  function trocarIds(v, m) {
    if (typeof v === 'string') return m.has(v) ? m.get(v) : v;
    if (Array.isArray(v)) return v.map(function (x) { return trocarIds(x, m); });
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(function (x) { return [m.has(x[0]) ? m.get(x[0]) : x[0], trocarIds(x[1], m)]; }));
    return v;
  }
  async function gravarVarios(l) { for (var i = 0; i < l.length; i += 5) await Promise.all(l.slice(i, i + 5).map(function (x) { return x[0].set(x[1], x[2] || {}); })); }
  async function importarProva(b, docs, p) {
    var a = await fbAccount(), eu = a.profile.uid, col = db.collection('alunos'), linha = b.colecoes.administradores[p.ownerId], enc = encodeURIComponent; if (!linha) throw new Error('O backup não tem os dados desta prova.');
    var lido = fbReadState(fbProfile(p.ownerId, linha), linha, docs, p.provaId), m = new Map(), id = crypto.randomUUID();
    lido.state.players.concat(lido.state.matches).forEach(function (x) { m.set(x.id, crypto.randomUUID()); });
    var st = trocarIds(lido.state, m); if (st.settings.qrCode) st.settings = Object.assign({}, st.settings, { qrCode: qrAlunos() }); /* o antigo abre a plataforma original */
    var antiga = (linha.provas || {})[p.provaId] || {}, meta = { title: st.settings.title, version: 0, createdAt: antiga.createdAt || new Date().toISOString(), state: { settings: st.settings, matches: [], courts: st.courts, audit: [], awards: [] } };
    var tamanho = Object.assign({}, st); delete tamanho.players; delete tamanho.ladders;
    if (JSON.stringify(a.row.provas || {}).length + JSON.stringify(tamanho).length > 790000) throw new Error('Não há espaço nesta conta para mais esta prova.');
    await a.ref.update(new firebase.firestore.FieldPath('provas', id), fbClean(meta));
    try {
      await fbMutate(id, undefined, async function (v) { Object.assign(v.state, st); return { ok: true, skipAutoSchedule: true }; });
      var por = [];
      lido.credentialRecords.forEach(function (c) { if (!c.login || !/^\d{4,12}$/.test(c.pin)) return; por.push([col.doc(m.get(c.playerId)), { semAcesso: true, acessoPendente: { cc: c.login, pin: c.pin } }, { merge: true }]); });
      lido.state.players.forEach(function (x) { var f = b.colecoes.alunos['__foto__' + enc(x.id)]; if (f && validPlayerPhoto(f.foto)) por.push([Seguro.fotos(eu, id).doc(m.get(x.id)), { tipo: 'foto', fotoDono: eu, fotoProva: id, playerId: m.get(x.id), foto: f.foto, atualizado: new Date().toISOString() }]); });
      var imagens = new Set(), juntar = function (d, ref, extra) { (JSON.stringify(d).match(/img:[0-9a-f]+/g) || []).forEach(function (x) { imagens.add(x.slice(4)); }); por.push([ref, Object.assign({}, d, { certDono: eu }, extra)]); };
      ['cert', 'medalha'].forEach(function (k) { var d = b.colecoes.alunos['__' + k + '__' + enc(p.ownerId) + '__' + enc(p.provaId)]; if (d) juntar(d, col.doc('__' + k + '__' + enc(eu) + '__' + enc(id)), { certProva: id }); });
      for (var k of ['certmodelos', 'medalhamodelos']) { var d = b.colecoes.alunos['__' + k + '__' + enc(p.ownerId) + '__conta'], ref = col.doc('__' + k + '__' + enc(eu) + '__conta'); if (d && !(await ref.get()).exists) juntar(d, ref); }
      imagens.forEach(function (h) { var d = b.colecoes.alunos['__certimg__' + enc(p.ownerId) + '__' + h]; if (d) por.push([col.doc('__certimg__' + enc(eu) + '__' + h), Object.assign({}, d, { certDono: eu })]); });
      await gravarVarios(por); return id;
    } catch (e) { await chamar('deleteTournament', { id: id }).catch(function () {}); throw e; }
  }
  async function importarOriginal(b) {
    if (b.versao !== 1 || !Array.isArray(b.provas) || !b.colecoes || !b.colecoes.administradores || !b.colecoes.alunos) throw new Error('Este backup não pode ser usado nesta versão.');
    if (Seguro.god()) throw new Error('Este é um backup da plataforma original. Entra com a conta onde queres ficar com as provas e escolhe «Repor cópia».');
    /* As datas da base de dados vêm como { __data__: '…' } */
    var datas = function (v) { return v && typeof v === 'object' ? (typeof v.__data__ === 'string' ? v.__data__ : Array.isArray(v) ? v.map(datas) : Object.fromEntries(Object.entries(v).map(function (x) { return [x[0], datas(x[1])]; }))) : v; };
    b = Object.assign({}, b, { colecoes: datas(b.colecoes) });
    var a = await fbAccount(), l = await escolherProvas(b, new Set(fbCatalog(a.profile, a.row).map(function (x) { return x.title; }))); if (!l) return false;
    var docs = Object.entries(b.colecoes.alunos).map(function (x) { return { id: x[0], exists: true, data: function () { return x[1]; } }; });
    var d = document.createElement('dialog'), dizer = function (t) { d.querySelector('p').textContent = t; }, boas = 0, faltam = 0, falhas = []; d.className = 'ed-condicoes';
    d.innerHTML = '<div class="form-body"><h2>A trazer as provas</h2><p role="status"></p><p class="muted">Não feches esta página.</p></div>'; d.oncancel = function (ev) { ev.preventDefault(); }; document.body.append(d); d.showModal();
    for (var i = 0; i < l.length; i++) try {
      var nome = l[i].nome, n = '(' + (i + 1) + ' de ' + l.length + ')'; dizer(nome + ' ' + n + ': a gravar alunos e jogos…');
      var id = await importarProva(b, docs, l[i]); boas++;
      var ac = await Seguro.criarAcessos(a.profile.uid, id, function (f, t) { dizer(nome + ' ' + n + ': acessos dos alunos, ' + f + ' de ' + t + '…'); }).catch(function (e) { return { faltam: 1, erro: e }; }); faltam += ac.faltam;
    } catch (e) { falhas.push(l[i].nome + ': ' + e.message); }
    await new Promise(function (ok) {
      d.oncancel = null; d.onclose = function () { d.remove(); ok(); };
      d.innerHTML = '<div class="form-body"><h2>' + (boas ? 'Provas trazidas' : 'As provas não foram trazidas') + '</h2>' + (boas ? '<p>' + (boas === 1 ? '1 prova ficou' : boas + ' provas ficaram') + ' nesta conta, com alunos, classificações e jogos.</p><p>Os alunos entram na Área do Atleta desta aplicação com o mesmo login e PIN, e vão direto à prova. Os links dos resultados são novos.</p>' : '') + (faltam ? '<p>Ainda faltam criar acessos de alunos, porque o serviço de contas limita quantos se criam por hora. Mais tarde, abre Alunos e carrega em «Criar acessos em falta».</p>' : '') + falhas.map(function (x) { return '<p class="ed-erro">' + esc(x) + '</p>'; }).join('') + '<div class="actions"><button type="button">Continuar</button></div></div>';
      d.querySelector('button').onclick = function () { d.close(); };
    });
    return boas > 0;
  }
  async function pintarEmFalta(dono, prova) {
    var s = await Seguro.semAcesso(dono, prova), el = document.getElementById('ed-entrada'); if (!el || !s.docs.length) return;
    var x = document.createElement('div'); x.innerHTML = '<strong>' + s.docs.length + (s.docs.length === 1 ? ' aluno ainda sem acesso' : ' alunos ainda sem acesso') + '</strong><p class="muted">Ainda não conseguem entrar. Ficam com o login e o PIN com que foram importados.</p><button type="button" class="secondary" data-ed="acessos-em-falta">Criar acessos em falta</button>'; el.append(x);
  }

  /* ---------- Código e link para os alunos ---------- */
  async function pintarEntrada() {
    if (!document.getElementById('ed-entrada') || !selectedTournament) return;
    try {
      var t = fbTournamentTarget(selectedTournament, profile.uid), el = document.getElementById('ed-entrada'); if (!el) return;
      var web = window.ESCADA_WEB || (/^https?:$/.test(location.protocol) && location.hostname !== 'app.escada.invalid' ? location.href : '');
      var link = web ? new URL('aluno', web).href : '';
      el.innerHTML = '<div><strong>Entrada dos alunos</strong><p class="muted">Entram na Área do Atleta com o login e o PIN e vão direto à prova em que estão inscritos.</p></div>' + (link ? '<button type="button" class="secondary" data-ed="link-alunos" data-link="' + esc(link) + '">Copiar link</button>' : '');
      await pintarEmFalta(t.ownerId, t.provaId);
    } catch (e) { var x = document.getElementById('ed-entrada'); if (x) x.innerHTML = '<p class="muted">Não foi possível obter o link dos alunos. ' + esc(e.message) + '</p>'; }
  }

  /* ---------- Endereços de acesso, no início da Visão geral ---------- */
  var ultimos = {};
  function linhaEndereco(nome, url, nota) { return '<div class="ed-endereco"><div><strong>' + nome + '</strong><a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url.replace(/^https?:\/\//, '')) + '</a>' + (nota ? '<small class="muted">' + nota + '</small>' : '') + '</div><span><button type="button" class="secondary" data-ed="qr" data-nome="' + esc(nome) + '" data-link="' + esc(url) + '">QR</button><button type="button" class="secondary" data-ed="copiar-endereco" data-link="' + esc(url) + '">Copiar</button></span></div>'; }
  function geraisHTML() { return linhaEndereco('Gestão', gestaoUrl(), 'Para o organizador, com o seu utilizador e password.') + linhaEndereco('Área do Atleta', enderecoAlunos(), 'Os alunos entram com o login e o PIN dados pelo professor.') + linhaEndereco('Quadro de classificações', new URL('resultados.html', ESCADA_BASE()).href, 'Pede o utilizador e a password do organizador. O link próprio de cada prova, que abre sem entrar, aparece na Visão geral.'); }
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
  function enderecoAlunos() { return new URL('aluno', ESCADA_BASE()).href; }
  /* O mesmo QR em PNG, o formato que a prova guarda para o quadro de resultados */
  function qrAlunos() {
    var q = qrcode(0, 'M'), c = document.createElement('canvas'), x, l, i, j; q.addData(enderecoAlunos()); q.make(); l = q.getModuleCount(); c.width = c.height = (l + 8) * 10; x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; for (i = 0; i < l; i++) for (j = 0; j < l; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * 10, (i + 4) * 10, 10, 10); return c.toDataURL('image/png');
  }
  function gestaoUrl() { return new URL('.', ESCADA_BASE()).href; }
  async function pintarEnderecos() {
    var k = selectedTournament || '', el = document.getElementById('ed-enderecos'); if (!el || ultimos[k]) return;
    var h = linhaEndereco('Gestão', gestaoUrl(), 'Entra com o teu utilizador e a tua password.');
    if (k) try {
      var t = fbTournamentTarget(k, profile.uid), r = new URL('resultados.html', ESCADA_BASE()); r.searchParams.set('gestor', t.ownerId); r.searchParams.set('prova', t.provaId);
      h += linhaEndereco('Alunos', enderecoAlunos(), 'Entram com o login e o PIN e vão direto à sua prova.') + linhaEndereco('Ecrã de resultados desta prova', r.href, 'Quem tiver este link vê os resultados sem entrar.');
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
    if (n === 'userProfile') { var pf = await antigo(n, p); if (!Seguro.god()) setTimeout(function () { Seguro.indexarConta(pf.profile.uid).catch(function (e) { console.warn('Entrada dos alunos por atualizar.', e && e.code || e); }); }, 1500); return pf; }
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
      if (b.dataset.ed === 'acessos-em-falta') {
        b.disabled = true; var pr = fbTournamentTarget(selectedTournament, profile.uid), rs = await Seguro.criarAcessos(pr.ownerId, pr.provaId, function (f, t) { b.textContent = 'A criar… ' + f + ' de ' + t; });
        if (rs.erro) notice(rs.faltam + ' por criar. ' + rs.erro.message, true); else notice('Acessos criados.'); await refresh(true);
      }
      if (b.dataset.ed === 'enderecos') mostrarEnderecos();
      if (b.dataset.ed === 'copiar-endereco') { try { await navigator.clipboard.writeText(b.dataset.link); b.textContent = 'Copiado'; } catch (e) { prompt('Endereço', b.dataset.link); } setTimeout(function () { b.textContent = 'Copiar'; }, 1800); }
      if (b.dataset.ed === 'copia-total') { b.disabled = true; b.textContent = 'A preparar…'; try { var n = await descarregarTotal(); notice('Cópia total descarregada: ' + n + (n === 1 ? ' conta.' : ' contas.')); render(); } finally { b.disabled = false; b.textContent = 'Descarregar cópia total'; } }
    } catch (e) { notice(e.message, true); }
  });
  window.Contas = { qrAlunos: qrAlunos, enderecos: enderecos, mostrarEnderecos: mostrarEnderecos, passarDados: passarDados, descarregar: descarregar, repor: repor, entradaAlunos: function () { setTimeout(pintarEntrada); return '<div class="ed-entrada" id="ed-entrada"></div>'; } };
})();
