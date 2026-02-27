import { NextResponse } from "next/server";
import pool from "../../../lib/utils/db";

export async function GET() {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT registration_open_hour, registration_close_hour, registration_closed FROM site_settings WHERE id = 1'
    );

    const settings = result.rows[0];
    const openHour: number = settings?.registration_open_hour ?? 12;
    const closeHour: number = settings?.registration_close_hour ?? 22;
    const registrationClosed: boolean = settings?.registration_closed ?? false;

    if (registrationClosed) {
      return NextResponse.json({ isAllowed: false }, { status: 200 });
    }

    const currentTime = new Date(Date.now());
    const currentDay = currentTime.getDay();
    const currentHour = currentTime.getHours() + 4; // UTC+4

    // Sunday = 0, Wednesday = 3, Monday = 1, Thursday = 4
    const isAllowed =
      (currentDay === 0 && currentHour >= openHour) ||
      (currentDay === 1 && currentHour <= closeHour) ||
      (currentDay === 3 && currentHour >= openHour) ||
      (currentDay === 4 && currentHour <= closeHour);

    return NextResponse.json({ isAllowed }, { status: 200 });
  } catch (error) {
    console.error('Error checking allowed times:', error);
    // Fallback to hardcoded defaults on error
    const currentTime = new Date(Date.now());
    const currentDay = currentTime.getDay();
    const currentHour = currentTime.getHours() + 4;
    const isAllowed =
      (currentDay === 0 && currentHour >= 12) ||
      (currentDay === 1 && currentHour <= 22) ||
      (currentDay === 3 && currentHour >= 12) ||
      (currentDay === 4 && currentHour <= 22);
    return NextResponse.json({ isAllowed }, { status: 200 });
  } finally {
    client.release();
  }
}
