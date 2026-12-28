import { availabilitycollection } from "./availability.model.js";
const loadAllavailability = () => {
    return availabilitycollection.find().toArray();
};
export default {
    loadAllavailability
};
