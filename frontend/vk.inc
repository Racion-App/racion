# Одинаковая инициализация на серверных страницах и в React, до скриптов сайта.
access_log off;
absolute_redirect off;
proxy_hide_header Cache-Control;
proxy_hide_header Content-Security-Policy;
add_header Cache-Control "private, no-store" always;
add_header X-Robots-Tag "noindex, nofollow" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'sha256-UgtD6nH9shfGnpUntr3lT82OaytSJIgDXzwjGad7D0g='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors https://vk.ru https://vk.com https://m.vk.ru https://m.vk.com https://web.vk.ru https://web.vk.com; base-uri 'none'; form-action 'self'; object-src 'none'" always;
sub_filter '<head>' '<head><meta name="robots" content="noindex,nofollow"><meta name="private-table" content="vk"><script src="/assets/vk-shell.js"></script>';
sub_filter_once on;
# Переходы между документами Chrome поддерживает только в основном окне.
sub_filter '</head>' '<style>@view-transition { navigation: none; }</style></head>';
