import type { Request, Response } from "express";
import availabilityService from "./availability.service.ts";

const getAllavailability=async(req:Request,res:Response)=>{
    const availability=await availabilityService.loadAllavailability()
    res.send(availability)
}

export default{
    getAllavailability
}