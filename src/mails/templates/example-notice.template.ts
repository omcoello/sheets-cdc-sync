/**
 * The notice sent when an example has been processed.
 *
 * The template for a mail: a plain Handlebars string, filled by the service that
 * sends it, so the markup can be read and changed without reading code.
 */
export const EXAMPLE_NOTICE_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
    <meta name="viewport" content="width=device-width">
    <title>{{exampleName}}</title>
</head>
<body style="margin:0;padding:24px;background:#eceff1;font-family:Arial,Helvetica,sans-serif;color:#263238">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
           style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:4px">
        <tr>
            <td style="padding:24px">
                <h1 style="margin:0 0 16px;font-size:20px">Example processed</h1>
                <p style="margin:0 0 8px">
                    <strong>{{exampleName}}</strong> ({{exampleUuid}}) was processed at {{processedAt}}.
                </p>
                <p style="margin:0;font-size:12px;color:#607d8b">
                    This message was sent automatically. Do not reply.
                </p>
            </td>
        </tr>
    </table>
</body>
</html>
`;
