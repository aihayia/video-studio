window.drawLive = function (frame, theme) {
  document.querySelector('#back-band').setAttribute('fill', theme.secondary);
  document.querySelector('#front-badge').setAttribute('fill', theme.highlight);
  document.querySelector('#playhead').setAttribute('width', String(frame * 2));
};
