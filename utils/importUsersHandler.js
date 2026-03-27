const ExcelJS = require('exceljs');
const crypto = require('crypto');

/**
 * Generate a random password of given length (alphanumeric + special chars)
 */
function generateRandomPassword(length = 16) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$!';
    let password = '';
    const randomBytes = crypto.randomBytes(length);
    for (let i = 0; i < length; i++) {
        password += chars[randomBytes[i] % chars.length];
    }
    return password;
}

/**
 * Safely extract string value from an ExcelJS cell.
 * Excel may store emails as hyperlink objects: { text: 'a@b.com', hyperlink: 'mailto:a@b.com' }
 * or rich text arrays: [{ text: 'a@b.com' }]
 */
function getCellValue(cell) {
    const val = cell.value;
    if (val === null || val === undefined) return '';

    // Hyperlink object: { text, hyperlink }
    if (typeof val === 'object' && val.text !== undefined) {
        return String(val.text).trim();
    }

    // Rich text array: [{ text: '...' }, ...]
    if (Array.isArray(val)) {
        return val.map(v => (v && v.text ? v.text : '')).join('').trim();
    }

    // Formula result
    if (typeof val === 'object' && val.result !== undefined) {
        return String(val.result).trim();
    }

    return String(val).trim();
}

/**
 * Parse an uploaded Excel/CSV file and return array of { username, email }
 * Expects first row = header: username, email
 */
async function parseImportFile(filePath) {
    const workbook = new ExcelJS.Workbook();
    const ext = filePath.split('.').pop().toLowerCase();

    if (ext === 'csv') {
        await workbook.csv.readFile(filePath);
    } else {
        await workbook.xlsx.readFile(filePath);
    }

    const worksheet = workbook.worksheets[0];
    const users = [];

    // Find header row (row 1)
    const headerRow = worksheet.getRow(1);
    let usernameCol = -1;
    let emailCol = -1;

    headerRow.eachCell((cell, colNumber) => {
        const val = getCellValue(cell).toLowerCase();
        if (val === 'username') usernameCol = colNumber;
        if (val === 'email') emailCol = colNumber;
    });

    if (usernameCol === -1 || emailCol === -1) {
        throw new Error('File phải có cột "username" và "email"');
    }

    // Read data rows (from row 2)
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // skip header
        const username = getCellValue(row.getCell(usernameCol));
        const email = getCellValue(row.getCell(emailCol));
        if (username && email) {
            users.push({ username, email });
        }
    });

    return users;
}

module.exports = { generateRandomPassword, parseImportFile };
