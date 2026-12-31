export function signInEmail(code) {
  // Keep the code in one text node so selecting and copying it preserves every character.
  const htmlCode = code.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const instruction = 'Enter this code on the Blindside sign-in page to open your private football notebook.';
  const expiry = 'This code expires in ten minutes.';
  return {
    subject: 'Your Blindside sign-in code',
    text: `Your Blindside sign-in code\n\n${code}\n\n${instruction} ${expiry}`,
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Your Blindside sign-in code</title>
</head>
<body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#141414;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f4f4f4">
    <tr><td align="center" style="padding:32px 12px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:480px;border-radius:16px;">
        <tr><td bgcolor="#000000" style="border-radius:16px 16px 0 0;padding:22px 24px;color:#ffffff;font-size:24px;font-weight:700;letter-spacing:-1px;">
          <span aria-hidden="true" style="display:inline-block;margin-right:6px;font-size:0;line-height:0;transform:skewX(-17deg);">
            <span style="display:inline-block;width:5px;height:11px;background:#b3a3ff;"></span>
            <span style="display:inline-block;width:5px;height:16px;margin-left:2px;background:#b3a3ff;"></span>
            <span style="display:inline-block;width:5px;height:21px;margin-left:2px;background:#b3a3ff;"></span>
          </span>Blindside
        </td></tr>
        <tr><td style="padding:28px 24px 32px;">
          <h1 style="margin:0 0 10px;font-size:28px;line-height:34px;letter-spacing:-1px;color:#141414;">Your sign-in code</h1>
          <p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#323232;">${instruction}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr><td align="center" bgcolor="#f4f4f4" style="padding:18px 4px;border-left:3px solid #6142ff;border-radius:4px;color:#141414;font:700 20px/28px 'Courier New',monospace;">${htmlCode}</td></tr>
          </table>
          <p style="margin:14px 0 0;color:#6e6e6e;font-size:14px;line-height:21px;">${expiry}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  };
}
