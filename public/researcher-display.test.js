import {describe,it,expect} from 'vitest';
import {holdLabel} from './researcher-display.js';
describe('Evidence-backed inline durations',()=>{
 it('keeps the user-assigned Short-Term checkpoint rather than replacing it with actual duration',()=>{expect(holdLabel({hold:'3 days'},{metrics:{average_actual_sessions:40}}).text).toBe('3D');});
 it('labels Sports observed average honestly and updates from newer saved evidence',()=>{expect(holdLabel({hold:'Duration pending'},{asOf:'2026-12-08',metrics:{average_actual_sessions:'42.095238'}}).text).toBe('42.1 sessions avg');expect(holdLabel({hold:'Duration pending'},{metrics:{average_actual_sessions:39}}).text).toBe('39.0 sessions avg');});
 it('does not invent a duration without evidence',()=>{expect(holdLabel({hold:'Duration pending'},{metrics:{}}).text).toBe('Duration pending');});
});
