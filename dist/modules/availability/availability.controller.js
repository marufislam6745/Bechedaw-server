import availabilityService from "./availability.service.js";
const getAllavailability = async (req, res) => {
    const availability = await availabilityService.loadAllavailability();
    res.send(availability);
};
export default {
    getAllavailability
};
