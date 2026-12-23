import { db } from "../../config/db.ts";

export interface Iavailability{
    _id:string,
    name:string,
    roll:number,
    department:string,
    address:string
}
export const availabilitycollection=db.collection<Iavailability>('availability')