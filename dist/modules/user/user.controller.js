import userService from "./user.service.js";
const getAllUser = async (req, res, next) => {
    try {
        const users = await userService.loadAllUser();
        res.status(200).json({ success: true, data: users, message: "Users fetched successfully" });
    }
    catch (error) {
        next(error);
    }
};
const updateUserStatus = async (req, res, next) => {
    try {
        const user = await userService.updateUserStatus(req.user, req.params.id, req.body?.status);
        res.status(200).json({ success: true, data: user, message: "Account status updated successfully" });
    }
    catch (error) {
        next(error);
    }
};
export default {
    getAllUser,
    updateUserStatus
};
