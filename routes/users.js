var express = require("express");
var router = express.Router();
let { checkLogin, CheckPermission } = require('../utils/authHandler')
let { userCreateValidator
    , userUpdateValidator
    , handleResultValidator } = require('../utils/validatorHandler')
let userController = require("../controllers/users");
let roleModel = require('../schemas/roles');
let multer = require('multer');
let path = require('path');
let fs = require('fs');
let { generateRandomPassword, parseImportFile } = require('../utils/importUsersHandler');
let { sendPasswordMail } = require('../utils/senMailHandler');

// Multer config: store uploaded file to /uploads/imports/
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = path.join(__dirname, '../uploads/imports');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, 'import-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    fileFilter: function (req, file, cb) {
        const allowed = ['.xlsx', '.xls', '.csv'];
        const ext = path.extname(file.originalname).toLowerCase();
        if (allowed.includes(ext)) {
            cb(null, true);
        } else {
            cb(new Error('Chỉ hỗ trợ file Excel (.xlsx, .xls) hoặc CSV (.csv)'));
        }
    }
});


// GET all users (ADMIN only)
router.get("/", checkLogin, CheckPermission("ADMIN")
    , async function (req, res, next) {
        let users = await userController.GetAllUser();
        res.send(users);
    });

// GET user by id
router.get("/:id", async function (req, res, next) {
    try {
        let result = await userController.FindById(req.params.id);
        if (result) {
            res.send(result);
        } else {
            res.status(404).send({ message: "id not found" });
        }
    } catch (error) {
        res.status(404).send({ message: "id not found" });
    }
});

// POST /import - Import users from Excel/CSV file
// Expects multipart/form-data with field name "file"
router.post("/import", checkLogin, CheckPermission("ADMIN"), upload.single('file'),
    async function (req, res, next) {
        if (!req.file) {
            return res.status(400).send({ message: "Vui lòng upload file Excel hoặc CSV" });
        }

        const results = {
            success: [],
            failed: []
        };

        try {
            // 1. Parse file
            const usersFromFile = await parseImportFile(req.file.path);

            if (usersFromFile.length === 0) {
                return res.status(400).send({ message: "File không có dữ liệu hoặc sai định dạng header" });
            }

            // 2. Find role "user"
            const userRole = await roleModel.findOne({ name: "user", isDeleted: false });
            if (!userRole) {
                return res.status(400).send({ message: 'Không tìm thấy role "user" trong hệ thống. Vui lòng tạo role "user" trước.' });
            }

            // Helper: delay to respect Mailtrap free plan rate limit (1 email/second)
            const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

            // 3. Process each user
            for (const userData of usersFromFile) {
                try {
                    // Check duplicate username / email
                    const existByUsername = await userController.FindByUsername(userData.username);
                    if (existByUsername) {
                        results.failed.push({ ...userData, reason: `Username "${userData.username}" đã tồn tại` });
                        continue;
                    }
                    const existByEmail = await userController.FindByEmail(userData.email);
                    if (existByEmail) {
                        results.failed.push({ ...userData, reason: `Email "${userData.email}" đã tồn tại` });
                        continue;
                    }

                    // Generate random 16-char password
                    const rawPassword = generateRandomPassword(16);

                    // Create user (schema pre-save hook will hash the password)
                    const newUser = userController.CreateAnUser(
                        userData.username,
                        rawPassword,
                        userData.email,
                        userRole._id,   // role
                        '',             // fullname
                        undefined,      // avatar (use schema default)
                        false,          // status
                        0               // loginCount
                    );
                    await newUser.save();

                    // Wait 1.1s before sending to respect Mailtrap rate limit
                    await delay(1100);

                    // Send email with raw password
                    try {
                        await sendPasswordMail(userData.email, userData.username, rawPassword);
                    } catch (mailErr) {
                        console.error(`Gửi email thất bại cho ${userData.email}:`, mailErr.message);
                        // Still count as success (user was created)
                        results.success.push({ username: userData.username, email: userData.email, emailSent: false });
                        continue;
                    }

                    results.success.push({ username: userData.username, email: userData.email, emailSent: true });

                } catch (userErr) {
                    results.failed.push({ ...userData, reason: userErr.message });
                }
            }

            // 4. Clean up uploaded file
            fs.unlink(req.file.path, () => {});

            res.send({
                message: `Import hoàn tất: ${results.success.length} thành công, ${results.failed.length} thất bại`,
                success: results.success,
                failed: results.failed
            });

        } catch (err) {
            // Clean up on error
            if (req.file && fs.existsSync(req.file.path)) {
                fs.unlink(req.file.path, () => {});
            }
            res.status(500).send({ message: err.message });
        }
    });


// POST create single user
router.post("/", userCreateValidator, handleResultValidator,
    async function (req, res, next) {
        try {
            let newItem = userController.CreateAnUser(
                req.body.username,
                req.body.password, req.body.email, req.body.role,
                req.body.fullName, req.body.avatarUrl, req.body.status, req.body.loginCount
            )
            await newItem.save();
            let saved = await userController.FindById(newItem._id);
            res.send(saved);
        } catch (err) {
            res.status(400).send({ message: err.message });
        }
    });

// PUT update user
router.put("/:id", userUpdateValidator, handleResultValidator, async function (req, res, next) {
    try {
        let id = req.params.id;
        let userModel = require('../schemas/users');
        let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });
        if (!updatedItem)
            return res.status(404).send({ message: "id not found" });
        let populated = await userController.FindById(updatedItem._id);
        res.send(populated);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

// DELETE user (soft delete)
router.delete("/:id", async function (req, res, next) {
    try {
        let id = req.params.id;
        let userModel = require('../schemas/users');
        let updatedItem = await userModel.findByIdAndUpdate(
            id,
            { isDeleted: true },
            { new: true }
        );
        if (!updatedItem) {
            return res.status(404).send({ message: "id not found" });
        }
        res.send(updatedItem);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

module.exports = router;