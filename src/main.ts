import { boot } from './game';

boot().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('afterbegin',
    '<pre style="padding:20px;color:#c25a45">' + String(err) + '</pre>');
});
