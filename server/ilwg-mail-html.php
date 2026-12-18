<?php
// I Love Web Games: turns a plain-text mail into an HTML mail in the site style.
// Used by ilwg-cron.php (Resend payload 'html' => ilwg_html_mail($text)); the plain text still goes as 'text'.

function ilwg_html_link($url, $label = null) {
    $u = htmlspecialchars($url, ENT_QUOTES);
    $l = $label === null ? htmlspecialchars(preg_replace('#^https?://#', '', $url), ENT_QUOTES) : $label;
    return '<a href="' . $u . '" style="color:#ffd34d;text-decoration:underline;">' . $l . '</a>';
}

function ilwg_html_button($url, $label, $bg = '#d81b4f', $fg = '#ffffff') {
    $u = htmlspecialchars($url, ENT_QUOTES);
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px;"><tr>'
        . '<td style="background:' . $bg . ';border-radius:999px;">'
        . '<a href="' . $u . '" style="display:inline-block;padding:12px 26px;font-family:Montserrat,Arial,Helvetica,sans-serif;'
        . 'font-weight:900;font-size:14px;letter-spacing:.3px;color:' . $fg . ';text-decoration:none;border-radius:999px;">' . $label . '</a>'
        . '</td></tr></table>';
}

function ilwg_html_mail($text) {
    $text = str_replace("\r\n", "\n", trim((string)$text));
    $blocks = preg_split("/\n{2,}/", $text);
    $body = '';
    $sign = '';
    $playDone = false;
    $featDone = false;

    // Signature = last block if it is short and has no link.
    $last = end($blocks);
    if ($last !== false && strlen($last) < 80 && strpos($last, 'http') === false && substr_count($last, "\n") <= 2) {
        $sign = array_pop($blocks);
    }

    foreach ($blocks as $b) {
        $b = trim($b);
        if ($b === '') continue;

        // Badge HTML snippet: show the badge, plus the code in a copy box.
        if (preg_match('#^<a\s[^>]*href="([^"]+)"[^>]*>\s*<img\s[^>]*src="([^"]+)"[^>]*>\s*</a>$#is', $b, $m)) {
            // Gmail does not show SVG, so the mail shows the PNG copy; the code box keeps the SVG for their site.
            $img = preg_replace('#\.svg$#', '.png', $m[2]);
            $w = preg_match('#width="(\d+)"#', $b, $mw) ? $mw[1] : '230';
            $body .= '<p style="margin:0 0 10px;"><a href="' . htmlspecialchars($m[1], ENT_QUOTES) . '"><img src="'
                . htmlspecialchars($img, ENT_QUOTES) . '" alt="Play it on I Love Web Games" width="' . $w . '" height="56" style="display:block;border:0;"></a></p>'
                . '<div style="margin:0 0 18px;padding:12px 14px;background:#0d1117;border:1px solid rgba(255,255,255,0.12);border-radius:10px;'
                . 'font-family:Consolas,Menlo,monospace;font-size:12px;line-height:1.5;color:#cbd5e1;word-break:break-all;">'
                . htmlspecialchars($b, ENT_QUOTES) . '</div>';
            continue;
        }

        $html = htmlspecialchars($b, ENT_QUOTES);
        $html = preg_replace_callback('#https?://[^\s<]+#', function ($m) {
            $url = rtrim(html_entity_decode($m[0], ENT_QUOTES), '.,);');
            $tail = substr(html_entity_decode($m[0], ENT_QUOTES), strlen($url));
            return ilwg_html_link($url) . htmlspecialchars($tail, ENT_QUOTES);
        }, $html);
        $html = nl2br($html, false);

        // First line becomes a greeting style if it starts with Hi/Hello.
        $style = 'margin:0 0 16px;font-size:15px;line-height:1.6;color:#e2e8f0;';
        if (preg_match('/^(Hi|Hello|Hey)\b/', $b) && strpos($b, "\n") === false && strlen($b) < 60) {
            $style = 'margin:0 0 16px;font-size:17px;line-height:1.4;color:#ffffff;font-weight:700;';
        }
        $body .= '<p style="' . $style . '">' . $html . '</p>';

        if (!$playDone && preg_match('#https://ilovewebgames\.com/games/[a-z0-9\-]+/#i', $b, $m)) {
            $body .= ilwg_html_button($m[0], '&#9654;&nbsp; Play it on I Love Web Games');
            $playDone = true;
        }
        if (!$featDone && preg_match('#https://ilovewebgames\.com/featured/[^\s]*#i', $b, $m)) {
            $body .= ilwg_html_button(rtrim($m[0], '.,)'), 'Feature your game', '#ffd34d', '#16182e');
            $featDone = true;
        }
        if (!$playDone && !$featDone && preg_match('#https://ilovewebgames\.com/submit-game/[^\s]*#i', $b, $m)) {
            $body .= ilwg_html_button(rtrim($m[0], '.,)'), 'Submit your game', '#ffd34d', '#16182e');
            $featDone = true;
        }
    }

    $signHtml = '';
    if ($sign !== '') {
        $lines = explode("\n", trim($sign));
        $signHtml = '<p style="margin:8px 0 0;font-size:15px;line-height:1.5;color:#ffffff;font-weight:700;">' . htmlspecialchars(array_shift($lines), ENT_QUOTES) . '</p>';
        if ($lines) {
            $signHtml .= '<p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">' . nl2br(htmlspecialchars(implode("\n", $lines), ENT_QUOTES), false) . '</p>';
        }
    }

    return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"></head>'
        . '<body style="margin:0;padding:0;background:#0d1117;">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0d1117;"><tr><td align="center" style="padding:24px 12px;">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:Arial,Helvetica,sans-serif;">'
        // Header
        . '<tr><td style="padding:0 4px 16px;">'
        . '<a href="https://ilovewebgames.com/" style="text-decoration:none;">'
        . '<img src="https://ilovewebgames.com/assets/icon-192.png" width="36" height="36" alt="" style="vertical-align:middle;border:0;border-radius:9px;">'
        . '<span style="vertical-align:middle;margin-left:10px;font-family:Montserrat,Arial,Helvetica,sans-serif;font-weight:900;font-size:17px;letter-spacing:.5px;color:#ffffff;">I LOVE WEB GAMES</span>'
        . '</a></td></tr>'
        // Accent bar + card
        . '<tr><td style="height:4px;line-height:4px;font-size:0;background:#ff3d6e;background-image:linear-gradient(90deg,#ff3d6e,#a855f7,#ffd34d);border-radius:14px 14px 0 0;">&nbsp;</td></tr>'
        . '<tr><td style="background:#161d27;border:1px solid rgba(255,255,255,0.09);border-top:0;border-radius:0 0 14px 14px;padding:28px 28px 24px;">'
        . $body . $signHtml
        . '</td></tr>'
        // Footer
        . '<tr><td style="padding:16px 4px 0;font-size:12px;line-height:1.6;color:#64748b;text-align:center;">'
        . 'Free browser games. No download, no sign-up.<br>'
        . ilwg_html_link('https://ilovewebgames.com/', 'ilovewebgames.com') . ' &nbsp;·&nbsp; '
        . ilwg_html_link('https://ilovewebgames.com/indie-games/', 'Indie games') . ' &nbsp;·&nbsp; '
        . ilwg_html_link('https://ilovewebgames.com/submit-game/', 'Submit a game')
        . '</td></tr>'
        . '</table></td></tr></table></body></html>';
}
