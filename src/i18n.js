'use strict';

const MESSAGES = {
  ru: {
    'err.invalidPort': 'Некорректный порт сервера',
    'err.vlessUuid': 'В ссылке VLESS отсутствует UUID',
    'err.vmessParse': 'Не удалось разобрать ссылку VMess (ожидается base64 JSON)',
    'err.vmessAddr': 'В ссылке VMess отсутствует адрес или UUID',
    'err.uriNotString': 'Ссылка должна быть строкой',
    'err.unsupportedScheme': 'Поддерживаются только ссылки vless:// и vmess://, получено: {scheme}',
    'err.subInvalidUrl': 'Некорректная ссылка подписки',
    'err.subProtocol': 'Ссылка подписки должна начинаться с http:// или https://',
    'err.subTimeout': 'Таймаут загрузки подписки',
    'err.subFetch': 'Не удалось скачать подписку: {message}',
    'err.subStatus': 'Сервер подписки ответил {status}{detail}',
    'err.subEmpty': 'Подписка пустая',
    'err.subFormat': 'Не удалось распознать формат подписки (ожидается base64 или список ссылок)',
    'err.subNoConfigs': 'В подписке нет поддерживаемых конфигураций (vless/vmess)',
    'err.noServer': 'Добавьте и выберите сервер',
    'err.subNotFound': 'Подписка не найдена',
    'err.disconnectFirst': 'Сначала отключитесь',
    'err.coreNotFound': 'Ядро sing-box не найдено. Положите бинарник в папку core/ ({path})',
    'dialog.selectCore': 'Выберите бинарник sing-box',
    'log.coreExit': '[core] процесс завершён (code={code}, signal={signal})',
    'tray.tooltip': 'Flux Next',
    'tray.show': 'Открыть Flux Next',
    'tray.connect': 'Подключиться',
    'tray.disconnect': 'Отключиться',
    'tray.quit': 'Выход'
  },
  en: {
    'err.invalidPort': 'Invalid server port',
    'err.vlessUuid': 'The VLESS link has no UUID',
    'err.vmessParse': 'Could not parse the VMess link (base64 JSON expected)',
    'err.vmessAddr': 'The VMess link has no address or UUID',
    'err.uriNotString': 'The link must be a string',
    'err.unsupportedScheme': 'Only vless:// and vmess:// links are supported, got: {scheme}',
    'err.subInvalidUrl': 'Invalid subscription URL',
    'err.subProtocol': 'Subscription URL must start with http:// or https://',
    'err.subTimeout': 'Subscription download timed out',
    'err.subFetch': 'Could not download the subscription: {message}',
    'err.subStatus': 'Subscription server responded with {status}{detail}',
    'err.subEmpty': 'The subscription is empty',
    'err.subFormat': 'Could not recognize the subscription format (base64 or a link list expected)',
    'err.subNoConfigs': 'The subscription contains no supported configurations (vless/vmess)',
    'err.noServer': 'Add and select a server',
    'err.subNotFound': 'Subscription not found',
    'err.disconnectFirst': 'Disconnect first',
    'err.coreNotFound': 'sing-box core not found. Put the binary into the core/ folder ({path})',
    'dialog.selectCore': 'Select the sing-box binary',
    'log.coreExit': '[core] process exited (code={code}, signal={signal})',
    'tray.tooltip': 'Flux Next',
    'tray.show': 'Open Flux Next',
    'tray.connect': 'Connect',
    'tray.disconnect': 'Disconnect',
    'tray.quit': 'Quit'
  }
};

function tr(lang, key, vars = {}) {
  const table = MESSAGES[lang] || MESSAGES.ru;
  const template = table[key] ?? MESSAGES.ru[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}

module.exports = { tr, MESSAGES };
