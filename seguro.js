/* Contas da edição 2027: Firebase Authentication + regras do Firestore (firestore.rules). */
(function () {
  'use strict';
  var app, auth, pronto, aSair = Promise.resolve(); /* quem entra espera que a saída anterior acabe */
  var col = function () { return app.firestore().collection('alunos'); };
  var raiz = function (n) { return app.firestore().collection(n); };
  var hex = async function (t) { var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
  var projecao = function (dono, prova) { return '__torneio__' + encodeURIComponent(dono) + '__' + encodeURIComponent(prova); };
  var chaveAcesso = function (prova, cc) { return hex('acesso|' + prova + '|' + String(cc).trim()); };
  var senhaPin = function (email, pin) { return hex('pin|' + email + '|' + pin); };
  var LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var MSG = {
    'auth/invalid-email': 'Escreve um email válido.', 'auth/email-already-in-use': 'Este utilizador já existe.', 'auth/weak-password': 'A password precisa de 8 caracteres ou mais.',
    'auth/user-disabled': 'Esta conta está desativada.', 'auth/network-request-failed': 'Sem ligação à Internet. Tenta novamente.', 'auth/requires-recent-login': 'Volta a entrar e tenta novamente.',
    'auth/operation-not-allowed': 'O início de sessão por email ainda não está ativo no projeto Firebase (Authentication, Sign-in method, Email/Password).', 'auth/configuration-not-found': 'O Authentication ainda não está ativo no projeto Firebase.'
  };
  function erro(e, credenciais) {
    var c = e && e.code || '';
    if (/^auth\/(invalid-credential|invalid-login-credentials|wrong-password|user-not-found|missing-password)$/.test(c)) return new Error(credenciais);
    if (c === 'auth/too-many-requests') return new Error('Demasiadas tentativas seguidas. Espera alguns minutos e tenta novamente.');
    return MSG[c] ? new Error(MSG[c]) : e;
  }
  /* Cada página usa a sua sessão: um aluno e um professor podem entrar no mesmo browser. */
  function iniciar(cfg, nome) {
    app = firebase.initializeApp(cfg, nome); auth = app.auth(); auth.languageCode = 'pt'; /*EMULADOR*/
    pronto = auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(function () {}).then(function () { return new Promise(function (ok) { var fim = auth.onAuthStateChanged(function (u) { fim(); ok(u); }, function () { ok(null); }); }); });
    return app;
  }
  /* Conta criada numa ligação à parte, para não trocar a sessão de quem está a trabalhar. */
  async function criarOutra(email, senha) {
    var outra = firebase.initializeApp(app.options, 'criar-' + crypto.randomUUID()), a = outra.auth(); var auth = a; /*EMULADOR*/
    try { await a.setPersistence(firebase.auth.Auth.Persistence.NONE); var c = await a.createUserWithEmailAndPassword(email, senha); return c.user.uid; }
    catch (e) { throw e.code === 'auth/too-many-requests' ? new Error('O Firebase limita as contas novas por hora em cada rede. Espera e tenta novamente mais tarde.') : erro(e, 'Não foi possível criar a conta.'); }
    finally { outra.delete().catch(function () {}); }
  }

  /* ---------- Alunos ---------- */
  var feitas = new Map();
  function contaAluno(prova, cc, pin) {
    var k = prova + '|' + cc + '|' + pin;
    if (!feitas.has(k)) { var email = 'a' + Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return b.toString(16).padStart(2, '0'); }).join('') + '@alunos.torneio-escada.invalid'; feitas.set(k, senhaPin(email, pin).then(function (s) { return criarOutra(email, s); }).then(function (uid) { return { uid: uid, email: email }; })); feitas.get(k).catch(function () { feitas.delete(k); }); }
    return feitas.get(k);
  }
  /* Chamado dentro de fbMutate, depois de todas as leituras: acompanha logins, PIN, remoções e desclassificações. */
  async function gravarAcessos(tx, dono, prova, antes, depois, alunos) {
    var membros = col().doc(projecao(dono, prova)).collection('membros'), vivos = new Map(alunos.map(function (p) { return [p.id, p]; })), apagar = new Map(), por = new Map();
    for (var [id, p] of vivos) {
      var a = antes.get(id) || {}, d = depois.get(id) || {};
      if (d.cc === undefined) continue;
      var mudou = a.cc !== d.cc || a.pin !== d.pin || !d.uid, uid = d.uid;
      if (mudou) {
        var c = await contaAluno(prova, d.cc, d.pin); uid = d.uid = c.uid; depois.set(id, d);
        if (a.uid && a.uid !== uid) apagar.set('m' + a.uid, membros.doc(a.uid));
        if (a.cc !== undefined && a.cc !== d.cc) { var velha = await chaveAcesso(prova, a.cc); apagar.set(velha, raiz('acessos').doc(velha)); }
        var nova = await chaveAcesso(prova, d.cc); por.set(nova, [raiz('acessos').doc(nova), { ownerId: dono, provaId: prova, email: c.email }]);
      }
      var fora = p.status === 'disqualified', eraFora = a.status === 'disqualified';
      if (fora && uid) apagar.set('m' + uid, membros.doc(uid));
      else if (uid && (mudou || eraFora)) por.set('m' + uid, [membros.doc(uid), { playerId: id }]);
    }
    for (var [rid, r] of antes) if (!vivos.has(rid)) {
      if (r.uid) apagar.set('m' + r.uid, membros.doc(r.uid));
      if (r.cc !== undefined) { var k = await chaveAcesso(prova, r.cc); apagar.set(k, raiz('acessos').doc(k)); }
      apagar.set('f' + rid, col().doc(projecao(dono, prova)).collection('fotos').doc(rid));
    }
    apagar.forEach(function (ref, k) { if (!por.has(k)) tx.delete(ref); });
    por.forEach(function (x) { tx.set(x[0], x[1]); });
  }
  /* Os desafios dos alunos ficam na projeção; a gestão lê daí a escada e as penalizações mais recentes. */
  function aplicarProjecao(state, proj) {
    if (!proj || !proj.ladders) return;
    var oficiais = new Map(state.players.filter(function (p) { return p.status === 'official'; }).map(function (p) { return [p.id, p]; })), vistos = new Set();
    var nova = {}; ['M', 'F'].forEach(function (g) { nova[g] = (proj.ladders[g] || []).filter(function (id) { var p = oficiais.get(id); if (!p || vistos.has(id) || ladderOf(state, p) !== g) return false; vistos.add(id); return true; }); });
    ['M', 'F'].forEach(function (g) { state.ladders[g].forEach(function (id) { if (!vistos.has(id)) nova[g].push(id); }); }); state.ladders = nova;
    /* A validação de inscrições conta com os alunos na ordem da escada. */
    var lugar = new Map(nova.M.concat(nova.F).map(function (id, i) { return [id, i]; })), l = function (p) { return lugar.has(p.id) ? lugar.get(p.id) : 1e6; }; state.players.sort(function (x, y) { return l(x) - l(y); });
    var publicos = new Map((proj.players || []).map(function (p) { return [p.id, p]; }));
    state.players.forEach(function (p) { var q = publicos.get(p.id); if (!q) return; p.suspendedUntil = q.suspendedUntil || null; p.suspendedIndefinitely = q.suspendedIndefinitely === true; p.challengeBanUntil = q.challengeBanUntil || null; if (q.lastPenalty !== undefined) p.lastPenalty = q.lastPenalty || null; p.availabilityPreferences = q.availabilityPreferences == null ? null : q.availabilityPreferences; });
  }
  async function resolverCodigo(texto) {
    var c = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-HJ-KM-NP-Z2-9]{8}$/.test(c)) throw new Error('O código da prova tem 8 letras e números. Confirma-o com o teu professor.');
    var s = await raiz('codigos').doc(c).get({ source: 'server' }); if (!s.exists) throw new Error('Este código de prova não existe. Confirma-o com o teu professor.');
    var d = s.data(); return { dono: d.ownerId, prova: d.provaId };
  }
  async function entrarAluno(prova, cc, pin) {
    var mau = 'Utilizador ou PIN incorreto.', s = await raiz('acessos').doc(await chaveAcesso(prova, cc)).get({ source: 'server' }); if (!s.exists) throw new Error(mau);
    var email = s.data().email, c; await pronto; await aSair;
    try { c = await auth.signInWithEmailAndPassword(email, await senhaPin(email, String(pin))); } catch (e) { throw erro(e, mau); }
    var r = await col().where('uid', '==', c.user.uid).get({ source: 'server' }), d = r.docs.find(function (x) { return x.data().provaId === prova && x.data().status !== 'disqualified'; });
    if (!d) { await auth.signOut(); throw new Error('O teu acesso já não está disponível. Fala com o teu professor.'); }
    return { id: d.id, row: d.data() };
  }
  /* Um aluno só pode mexer nestes campos da prova (ver firestore.rules). */
  function parteAluno(p) { return { ladders: p.ladders, matches: p.matches, players: p.players, challengeCooldowns: p.challengeCooldowns, version: p.version, updatedAt: p.updatedAt }; }

  /* ---------- Professores ---------- */
  /* O Firebase identifica contas por email. Quem escolhe só um nome de utilizador fica com um endereço interno, que nunca recebe correio. */
  var INTERNO = '@contas.torneio-escada.invalid';
  function normalEmail(v) {
    var t = String(v || '').trim().toLowerCase(); if (t.indexOf('@') >= 0) return t;
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(t)) throw new Error('O utilizador tem 3 a 30 letras sem acentos, números, ponto, hífen ou traço baixo. Também podes usar o teu email.');
    return t + INTERNO;
  }
  function nomeConta(v) { v = String(v || ''); return v.slice(-INTERNO.length) === INTERNO ? v.slice(0, -INTERNO.length) : v; }
  async function fichaConta(uid) { var s = await raiz('administradores').doc(uid).get({ source: 'server' }); return s.exists ? s.data() : null; }
  async function criarFicha(user, nome) {
    var ref = raiz('administradores').doc(user.uid);
    await app.firestore().runTransaction(async function (tx) {
      var f = await tx.get(ref); if (f.exists) return; var email = normalEmail(user.email);
      tx.set(ref, { username: email, usernameKey: email, name: String(nome || email).trim().slice(0, 120), role: 'general', enabled: true, authVersion: 1, provas: {}, criadaEm: new Date().toISOString() });
    });
  }
  async function registar(nome, email, senha) {
    if (String(senha).length < 8) throw new Error(MSG['auth/weak-password']); await pronto; await aSair; var c;
    try { c = await auth.createUserWithEmailAndPassword(normalEmail(email), senha); }
    catch (e) {
      if (e.code !== 'auth/email-already-in-use') throw erro(e, 'Não foi possível criar a conta.');
      /* Conta começada e interrompida a meio: conclui-se com a mesma password. */
      try { c = await auth.signInWithEmailAndPassword(normalEmail(email), senha); } catch (x) { throw new Error('Este utilizador já existe. Escolhe outro ou entra com a tua password.'); }
      if (await fichaConta(c.user.uid)) { await auth.signOut(); throw new Error('Este utilizador já existe. Entra com a tua password.'); }
    }
    await criarFicha(c.user, nome); return c.user;
  }
  async function entrar(email, senha) {
    await pronto; await aSair; var c, mau = 'Utilizador ou password incorretos.';
    try { c = await auth.signInWithEmailAndPassword(normalEmail(email), senha); } catch (e) { throw erro(e, mau); }
    var f = await fichaConta(c.user.uid);
    if (!f || f.deleted || f.deleting || f.enabled === false) { await auth.signOut(); throw new Error(f ? 'Esta conta está desativada ou foi eliminada.' : 'Esta conta ainda não está completa. Usa «Criar conta» com o mesmo utilizador e password.'); }
    return { uid: c.user.uid, row: f };
  }
  async function novaPassword(email) { if (nomeConta(normalEmail(email)).indexOf('@') < 0) throw new Error('Esta conta não tem email, por isso a password não se pode recuperar.'); await pronto; await aSair; try { await auth.sendPasswordResetEmail(normalEmail(email)); } catch (e) { if (!/user-not-found/.test(e.code)) throw erro(e, 'Não foi possível enviar o email.'); } }
  async function mudarPassword(atual, nova) {
    if (String(nova).length < 8) throw new Error(MSG['auth/weak-password']); var u = auth.currentUser; if (!u) throw new Error('Volta a entrar.');
    try { await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, atual)); } catch (e) { throw erro(e, 'A password atual está incorreta.'); }
    try { await u.updatePassword(nova); } catch (e) { throw erro(e, 'Não foi possível mudar a password.'); }
    /* As sessões abertas antes desta deixam de valer (firestore.rules, «desde»). */
    try { await raiz('administradores').doc(u.uid).update({ desde: await horaEntrada(true) }); } catch (e) { throw new Error('A password mudou, mas não foi possível fechar as outras sessões. Confirma a internet e muda-a outra vez.'); }
  }
  async function horaEntrada(nova) { var t = await auth.currentUser.getIdTokenResult(!!nova); return Number(t.claims.auth_time); }

  /* ---------- GOD Mode, com o utilizador e a password do gerador de chaves ----------
     A password nunca sai daqui: segue só um resumo, e o que volta é a chave do gerador, fechada com a mesma password.
     Com ela faz-se uma cadeia: a raiz é uma assinatura e cada elo é o SHA-256 do anterior. godAtual/esc guarda o último elo
     usado; para entrar mostra-se o elo antes desse, que as regras conferem. Vale 2 horas pelo relógio da base de dados. */
  var CONTAS = 'https://contas.nunomscl.workers.dev', ELOS = 10000, HORAS2 = 72e5;
  var hexa = function (b) { return Array.from(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
  var b64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  async function chaveGerador(util, pw) {
    var S = crypto.subtle, e = new TextEncoder(), mau = 'Utilizador ou password incorretos, ou demasiadas tentativas.', r, j, f; util = util.trim().toLowerCase();
    var k = await S.importKey('raw', e.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    var ph = hexa(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('NL-CONTA|GOD|' + util), iterations: 600000 }, k, 256));
    try { r = await fetch(CONTAS + '/god/entrar', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ util: util, ph: ph }) }); } catch (x) { throw new Error(MSG['auth/network-request-failed']); }
    j = await r.json().catch(function () { return {}; }); if (r.status >= 500) throw new Error('O servidor não respondeu. Tenta outra vez daqui a pouco.');
    if (!r.ok || j.erro || !j.cofre) throw new Error(mau); f = j.cofre;
    try {
      k = await S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(f.sal), iterations: 600000 }, await S.importKey('raw', e.encode(pw.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      f = JSON.parse(new TextDecoder().decode(await S.decrypt({ name: 'AES-GCM', iv: b64(f.iv) }, k, b64(f.c))));
    } catch (x) { throw new Error(mau); }
    try { return await S.importKey('pkcs8', b64(f.ed), 'Ed25519', false, ['sign']); } catch (x) { throw new Error('Este navegador não permite esta entrada. Atualiza-o ou usa outro.'); }
  }
  /* Devolve { uid, row }. Se a password está certa mas falta ligar o gerador, o erro leva o código em «ligar». */
  async function entrarGerador(util, pw) {
    var ed = await chaveGerador(util, pw), l = [hexa(await crypto.subtle.sign('Ed25519', ed, new TextEncoder().encode('NL-GOD|ESC|firestore|cadeia-1')))];
    while (l.length <= ELOS) l.push(await hex(l[l.length - 1]));
    await pronto; await aSair; if (auth.currentUser) await auth.signOut(); var u;
    try { u = (await auth.signInAnonymously()).user; } catch (e) { throw /operation-not-allowed|admin-restricted/.test(e.code) ? new Error('Falta ativar o início de sessão anónimo no projeto Firebase.') : erro(e, 'Não foi possível entrar.'); }
    var a = raiz('godAtual').doc('esc'), meu = raiz('acessosGod').doc(u.uid);
    try {
      await app.firestore().runTransaction(async function (tx) {
        var d = await tx.get(a), i = d.exists ? l.indexOf(d.data().elo) : -1;
        /* o elo 1 é o último: o 0 é a própria assinatura e nunca se mostra */
        if (i < 2) throw Object.assign(new Error('A password está certa, mas falta ligar o gerador a esta aplicação.'), { ligar: l[ELOS] });
        tx.set(a, { elo: l[i - 1], uid: u.uid });
        tx.set(meu, { em: firebase.firestore.FieldValue.serverTimestamp(), username: 'Nuno Lopes', name: 'Nuno Lopes', role: 'admin', enabled: true, authVersion: 1, gerador: true });
      });
      return { uid: u.uid, row: (await meu.get({ source: 'server' })).data(), ate: Date.now() + HORAS2 };
    } catch (e) { await sair(); throw e.code === 'permission-denied' ? new Error('A entrada foi recusada. Tenta outra vez.') : e; }
  }
  function god() { return !!(auth && auth.currentUser && auth.currentUser.isAnonymous); }
  /* Os utilizadores anónimos servem para uma só entrada: apagam-se ao sair. */
  function sair() { return aSair = (async function () { var u = auth.currentUser; if (u && u.isAnonymous) await u.delete().catch(function () {}); await auth.signOut().catch(function () {}); })(); }
  /* Documento de quem está a usar a Gestão: a ficha da conta ou, no GOD Mode, a entrada com 2 horas. */
  function conta(uid) { return raiz(god() && uid === auth.currentUser.uid ? 'acessosGod' : 'administradores').doc(uid); }

  /* Código que os alunos escrevem uma vez (ou recebem no link) para chegar à sua prova. */
  var codigos = new Map();
  async function codigoProva(dono, prova) {
    var k = dono + '|' + prova; if (codigos.has(k)) return codigos.get(k);
    var c = raiz('codigos'), r = await c.where('ownerId', '==', dono).where('provaId', '==', prova).get(); if (r.docs.length) { codigos.set(k, r.docs[0].id); return r.docs[0].id; }
    for (var i = 0; i < 5; i++) { var novo = ''; while (novo.length < 8) { var b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 248) novo += LETRAS[b % 31]; } if ((await c.doc(novo).get()).exists) continue; await c.doc(novo).set({ ownerId: dono, provaId: prova }); codigos.set(k, novo); return novo; }
    throw new Error('Não foi possível criar o código da prova.');
  }
  async function apagarTodos(refs) { for (var i = 0; i < refs.length; i += 200) { var l = app.firestore().batch(); refs.slice(i, i + 200).forEach(function (r) { l.delete(r); }); await l.commit(); } }
  /* O que fica fora da coleção principal quando se elimina uma prova. */
  async function limparProva(dono, prova) {
    var p = col().doc(projecao(dono, prova)), refs = [], q = [p.collection('membros').get(), p.collection('fotos').get()].concat(['acessos', 'codigos'].map(function (n) { return raiz(n).where('ownerId', '==', dono).where('provaId', '==', prova).get(); }));
    (await Promise.all(q)).forEach(function (s) { s.docs.forEach(function (d) { refs.push(d.ref); }); }); await apagarTodos(refs); codigos.delete(dono + '|' + prova);
  }
  window.Seguro = { iniciar: iniciar, pronto: function () { return pronto; }, uid: function () { return auth.currentUser && auth.currentUser.uid; }, sair: sair, god: god, conta: conta, entrarGerador: entrarGerador, horaEntrada: horaEntrada, projecao: projecao, fotos: function (d, p) { return col().doc(projecao(d, p)).collection('fotos'); }, membros: function (d, p) { return col().doc(projecao(d, p)).collection('membros'); },
    gravarAcessos: gravarAcessos, aplicarProjecao: aplicarProjecao, resolverCodigo: resolverCodigo, entrarAluno: entrarAluno, parteAluno: parteAluno, registar: registar, entrar: entrar, novaPassword: novaPassword, mudarPassword: mudarPassword, criarOutra: criarOutra, normalEmail: normalEmail, nomeConta: nomeConta, codigoProva: codigoProva, limparProva: limparProva, apagarTodos: apagarTodos };
})();
