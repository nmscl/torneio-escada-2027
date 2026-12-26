/* Uma licença por conta. A chave, a marca da demonstração e a aceitação das condições ficam na ficha da conta
   (administradores/{uid}: licenca.chave, licenca.marca, condicoes), por isso valem em qualquer equipamento.
   O papel de administrador vem da base de dados e está protegido em firestore.rules. Usado por edicao.js. */
window.LicencaConta = function (o) {
  'use strict';
  var DIA = 864e5, CONDICOES = '2', LIC = null, ficha = null, dona = '', feitas = {}, aAbrir = null;
  /* Uma só aceitação, no botão Aceitar, com o texto completo a um toque (termos.html -> termos.js). */
  var TERMOS = '<details class="ed-linha-termos"><summary>Termos de utilização, com o acesso do criador aos dados e à password</summary><div class="ed-termos-texto" tabindex="0">' + window.ESCADA_TERMOS + '</div></details>';
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('[data-ed-termos]'); if (!a) return; ev.preventDefault();
    var d = document.createElement('dialog'); d.className = 'ed-condicoes ed-termos';
    d.innerHTML = '<div class="ed-termos-texto" tabindex="0">' + window.ESCADA_TERMOS + '</div><div class="actions"><button type="button">Fechar</button></div>';
    d.querySelector('button').onclick = function () { d.close(); }; d.onclose = function () { d.remove(); }; document.body.append(d); d.showModal(); d.querySelector('.ed-termos-texto').scrollTop = 0;
  });
  var sessao = function () { return fbSession ? fbSession.uid : ''; };
  var ref = function (uid) { return db.collection('administradores').doc(uid); };
  var pronta = function () { return !!ficha && dona === sessao(); };
  var admin = function () { return pronta() && ficha.role === 'admin'; };

  /* A licença é da conta. Se o GOD Mode passou os dados de outra conta para esta, a licença veio com eles («raiz»). */
  function raiz(uid, f) { return f && f.raiz || uid; }
  function licencaDe(uid) {
    var id = uid + '|' + raiz(uid, ficha);
    if (feitas[id]) return feitas[id];
    var loja = {
      /* sem sessão iniciada nesta conta não há chave: uma licença em espera não volta a ocupar lugar */
      getItem: function (k) { return /chave$/.test(k) && sessao() !== uid ? '' : localStorage.getItem(k); },
      setItem: function (k, v) { var velha = localStorage.getItem(k); localStorage.setItem(k, v); if (/chave$/.test(k) && v !== velha) guardarChave(uid, v, velha); }
    };
    return feitas[id] = NLicenca(Object.assign({ rawId: raiz(uid, ficha), conta: true, store: loja,
      marca2: { get: function () { return ficha && dona === uid && ficha.licenca && ficha.licenca.marca || ''; }, set: function (v) { guardarMarca(uid, v); } } }, o.licenca));
  }
  /* Uma chave eliminada só sai da ficha se ainda for a mesma: outro equipamento pode já ter posto uma nova. */
  function guardarChave(uid, nova, velha) {
    db.runTransaction(async function (tx) {
      var s = await tx.get(ref(uid)), l = s.exists && s.data().licenca || {}; if (!s.exists || !nova && l.chave !== velha) return;
      tx.update(ref(uid), { 'licenca.chave': nova });
    }).catch(function () { if (nova) o.falhou(); });
  }
  /* A marca muda muitas vezes (última data vista): só se grava quando muda a demonstração, ou uma vez por dia. */
  function guardarMarca(uid, v) {
    if (!ficha || dona !== uid) return;
    var p = function (x) { try { return atob(x).split('|'); } catch (e) { return []; } }, a = p(ficha.licenca && ficha.licenca.marca || ''), n = p(v);
    if (a[0] === n[0] && a[2] === n[2] && n[1] - a[1] < DIA) return;
    ficha.licenca = Object.assign({}, ficha.licenca, { marca: v }); ref(uid).update({ 'licenca.marca': v }).catch(function () {});
  }
  /* Antes da primeira operação de cada conta: lê a ficha e prepara a licença. */
  function preparar() {
    var uid = sessao(); if (!uid || pronta()) return Promise.resolve();
    if (aAbrir && aAbrir.uid === uid) return aAbrir.p;
    var p = Seguro.conta(uid).get({ source: 'server' }).then(function (s) {
      if (!s.exists || sessao() !== uid) return;
      ficha = s.data(); dona = uid; LIC = null; if (admin()) return;
      var c = ficha.licenca && ficha.licenca.chave;
      if (c !== undefined) try { localStorage.setItem('nl-esc-' + NLKey.hex(NLKey.deviceBytes('ESC', 'conta|' + raiz(uid, ficha))) + '-chave', c); } catch (e) {}
      var outraVez = feitas[uid + '|' + raiz(uid, ficha)]; LIC = licencaDe(uid); if (outraVez) LIC.ligar(o.pintar);
      vigiar(uid);
    }).finally(function () { if (aAbrir && aAbrir.p === p) aAbrir = null; o.pintar(); });
    aAbrir = { uid: uid, p: p }; return p;
  }
  /* Com a conta aberta: a chave posta pelo GOD Mode entra sozinha, e uma password mudada noutro equipamento fecha esta sessão.
     Pergunta de minuto a minuto e ao voltar à janela. Não usa um ouvinte: com ele, as leituras a seguir a gravar viriam atrasadas. */
  var parar = null;
  function vigiar(uid) {
    if (parar) parar(); var ver = function () { if (!document.hidden) olhar(uid).catch(function () {}); }, t = setInterval(ver, 6e4); addEventListener('focus', ver);
    parar = function () { clearInterval(t); removeEventListener('focus', ver); }; ver();
  }
  async function olhar(uid) {
    var hora = await Seguro.horaEntrada(), s = await ref(uid).get({ source: 'server' }); if (!s.exists || dona !== uid || !ficha) return; var d = s.data(), l = d.licenca || {};
    if (d.desde && d.desde > hora) return o.fechada('A sessão foi fechada porque a password mudou. Volta a entrar.');
    if (raiz(uid, d) !== raiz(uid, ficha)) return o.fechada('Os dados desta conta foram atualizados. Volta a entrar.');
    var nova = l.chave && LIC && l.chave !== localStorage.getItem('nl-esc-' + NLKey.hex(NLKey.deviceBytes('ESC', 'conta|' + raiz(uid, ficha))) + '-chave') && l.chave !== (ficha.licenca || {}).chave;
    ficha.licenca = l; if (nova) { LIC.ativar(l.chave); LIC.ligar(o.pintar); o.pintar(); }
  }
  function largar() { if (parar) parar(); parar = null; if (LIC) LIC.sair(); LIC = null; ficha = null; dona = ''; }

  var aceite = function () { return { versao: CONDICOES, data: new Date().toISOString() }; };
  /* Aceites uma vez por conta. As contas criadas pelo administrador veem-nas ao entrar pela primeira vez. */
  function condicoes() {
    if (!pronta() || admin() || ficha.condicoes && ficha.condicoes.versao === CONDICOES) return Promise.resolve();
    var uid = dona, d = document.createElement('dialog'); d.className = 'ed-condicoes';
    d.innerHTML = '<form class="form-body"><h2>Termos de utilização</h2><p>Para continuar a usar esta conta é preciso aceitar os termos. Se recusares, a sessão termina e os dados continuam guardados.</p>' + TERMOS + '<p class="ed-erro" role="alert"></p><div class="actions"><button type="submit">Aceitar</button><button type="button" class="secondary">Recusar</button></div></form>';
    document.body.append(d); d.showModal();
    return new Promise(function (ok, mal) {
      var fim = function (e) { d.remove(); if (e) mal(e); else ok(); };
      d.oncancel = function (ev) { ev.preventDefault(); };
      d.querySelector('.secondary').onclick = function () { fim(new Error('Para usar esta conta é preciso aceitar os termos de utilização.')); };
      d.querySelector('form').onsubmit = function (ev) {
        ev.preventDefault(); var c = aceite();
        ref(uid).update({ condicoes: c }).then(function () { if (ficha) ficha.condicoes = c; fim(); }, function () { d.querySelector('.ed-erro').textContent = 'Não foi possível guardar. Verifica a internet e tenta outra vez.'; });
      };
    });
  }
  /* Se falhar, a pergunta aparece ao entrar. */
  function aceitar(uid) { return ref(uid).update({ condicoes: aceite() }).catch(function () {}); }

  /* ---------- Contas dos clientes, vistas pelo GOD Mode ---------- */
  var PUB = '8c61feb4660303739c8836aabf1ecd14dd8be989382a3f66098edec73a6d4862';
  function codigoDe(uid, f) { return NLKey.deviceCode('ESC', 'conta|' + raiz(uid, f)); }
  function lerChave(uid, f, texto) { var k = NLKey.read(texto, NLKey.unhex(o.licenca.chavePublica || PUB)); return k && k.app === 'ESC' && (k.sessoes || NLKey.same(k.device, NLKey.deviceBytes('ESC', 'conta|' + raiz(uid, f)))) ? k : null; }
  function situacao(uid, f) {
    var l = f.licenca || {}, k = l.chave && lerChave(uid, f, l.chave), d = function (x) { return x.toLocaleDateString('pt-PT'); }, i;
    if (k) return !k.expires ? 'Ativada, sem data de fim' : (k.expires < Date.now() ? 'Licença terminada em ' : 'Ativada até ') + d(k.expires);
    try { i = +atob(l.marca).split('|')[0]; } catch (e) {} if (!i) return 'Demonstração por começar';
    i += o.licenca.diasDemo * DIA; return (i < Date.now() ? 'Demonstração terminada em ' : 'Demonstração até ') + d(new Date(i));
  }

  return { TERMOS: TERMOS, codigoDe: codigoDe, lerChave: lerChave, situacao: situacao, lic: function () { return pronta() ? LIC : null; }, ficha: function () { return ficha; }, dona: function () { return dona; }, pronta: pronta, admin: admin, preparar: preparar, largar: largar, condicoes: condicoes, aceitar: aceitar };
};
