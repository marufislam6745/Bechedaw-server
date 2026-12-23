import { availabilitycollection } from "./availability.model.ts"

const loadAllavailability=()=>{
    return availabilitycollection.find().toArray()
}

export default{
    loadAllavailability
}