/* Ligação da edição 2027 à sua base de dados.
   firebase: projeto Firebase torneio-escada-2027, só desta edição (nunca o da escola).
   enderecoWeb: endereço https onde a pasta web está publicada (links e QR Code para os alunos). */
window.ESCADA_LIGACAO = { firebase: {
  apiKey: 'AIzaSyBPCNmEfm0S_xWvmwW2GR8lfyOD0xqrr8A', authDomain: 'torneio-escada-2027.firebaseapp.com', projectId: 'torneio-escada-2027',
  storageBucket: 'torneio-escada-2027.firebasestorage.app', messagingSenderId: '95943578943', appId: '1:95943578943:web:c9929ca8805d990353ef8a' }, enderecoWeb: 'https://nmscl.github.io/torneio-escada-2027/' };
(function () {
  var L = window.ESCADA_LIGACAO, guardada = null;
  try { guardada = JSON.parse(localStorage.getItem('escada27:ligacao') || 'null'); } catch (e) {}
  window.ESCADA_FIREBASE = L.firebase || (guardada && guardada.firebase) || null;
  window.ESCADA_WEB = String(L.enderecoWeb || (guardada && guardada.enderecoWeb) || '').replace(/\/*$/, '/').replace(/^\/$/, '');
  /* Base para links públicos: nas aplicações instaladas o endereço interno não serve para os alunos. */
  window.ESCADA_BASE = function () { return window.ESCADA_WEB || location.href; };
  if (!window.ESCADA_FIREBASE && !/ligacao\.html$/.test(location.pathname)) location.replace('ligacao.html');
})();
