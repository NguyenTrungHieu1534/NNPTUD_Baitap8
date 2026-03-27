const nodemailer = require("nodemailer");

// Create a transporter using Mailtrap SMTP credentials.
const transporter = nodemailer.createTransport({
    host: "sandbox.smtp.mailtrap.io",
    port: 2525,
    secure: false,
    auth: {
        user: "ccc2830974fe8a",
        pass: "15600ebe5ac471",
    },
});

// Send reset password link
module.exports = {
    sendMail: async function (to, url) {
        const info = await transporter.sendMail({
            from: 'admin@hehehe.com',
            to: to,
            subject: "Reset Password",
            text: "Click vào đây để đổi mật khẩu",
            html: `Click vào <a href="${url}">đây</a> để đổi mật khẩu`,
        });
    },

    // Send newly imported account credentials to user
    sendPasswordMail: async function (to, username, password) {
        const info = await transporter.sendMail({
            from: '"Admin System" <admin@hehehe.com>',
            to: to,
            subject: "Tài khoản của bạn đã được tạo",
            text: `Xin chào ${username},\n\nTài khoản của bạn đã được tạo thành công.\nUsername: ${username}\nPassword: ${password}\n\nVui lòng đổi mật khẩu sau khi đăng nhập.`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
                    <h2 style="color: #4A90E2;">🎉 Tài khoản của bạn đã được tạo</h2>
                    <p>Xin chào <strong>${username}</strong>,</p>
                    <p>Tài khoản của bạn đã được tạo thành công. Dưới đây là thông tin đăng nhập:</p>
                    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                        <tr style="background-color: #f5f5f5;">
                            <td style="padding: 10px; border: 1px solid #ddd; font-weight: bold;">Username</td>
                            <td style="padding: 10px; border: 1px solid #ddd;">${username}</td>
                        </tr>
                        <tr>
                            <td style="padding: 10px; border: 1px solid #ddd; font-weight: bold;">Password</td>
                            <td style="padding: 10px; border: 1px solid #ddd; font-family: monospace; font-size: 16px; color: #e74c3c;">${password}</td>
                        </tr>
                    </table>
                    <p style="color: #e74c3c;"><strong>⚠️ Vui lòng đổi mật khẩu ngay sau khi đăng nhập lần đầu!</strong></p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                    <p style="color: #999; font-size: 12px;">Email này được gửi tự động, vui lòng không reply.</p>
                </div>
            `,
        });
        return info;
    }
}