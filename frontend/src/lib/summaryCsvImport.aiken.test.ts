import { describe, expect, it } from 'vitest';
import { parseSummaryCsvImport } from './summaryCsvImport';

const AIKEN_SAMPLE_CSV = `"UnitID","LotID","AssetTag","Created","ProductType","Manufacturer","Model","Chassis","PartNumber","SerialNumber","DisplaySize","Resolution","Processor","ProcSpeed","ProcGen","RAM","Storage1Size","Storage1Type","Storage1Model","Storage1Serial","Optical","Keyb","Webcam","Videocard","COA","OSRestored","ObservCodes","ObservNotes","Grade","WarehLocation","CMOS test result","Speaker test result","LCD test result","Keyboard test result","Touchpad test result","WiFi test result","Battery test result","Webcam test result","Next Step","BatterySize","Erasure method 1","Erasure result 1"
"100274","1033","HB068130-13","2026-06-17 16:20:43","LAPTOP","DELL","LATITUDE 5420","LAPTOP","0A20","C3N99K3","13.9""","1920x1080","CORE I5-1145G7 2.60 GHZ","2.60 GHz","i5 11th GEN","16 GB","256 GB","NVME SSD","PC SN530 NVME WDC 256GB","213848805509","","","1","INTEL TIGERLAKE GT2 [IRIS XE ] GRAPHICS","WINDOWS OEM","Windows 11 Pro SP2021 64 USA (5)","","low battery health","A","Ebay AK01 6/15/26","Pass","Pass","Pass","Pass (Fail keys: 3)","","","Fail","Pass","","92 %","Zeros","Erased"
"100296","1033","HB068130-7","2026-06-18 12:59:11","LAPTOP","DELL","LATITUDE 5420","LAPTOP","0A20","DLW61J3","13.9""","1920x1080","CORE I5-1145G7 2.60 GHZ","2.60 GHz","i5 11th GEN","16 GB","256 GB","NVME SSD","BC711 NVME SK HYNIX 256GB","FSA6N79661320774Z","","","1","INTEL TIGERLAKE GT2 [IRIS XE ] GRAPHICS","WINDOWS OEM","Windows 11 Pro SP2021 64 USA (5)","","Minor scratching on top cabinet ; Minor scratches on bottom cabinet","B","Clean MM01 6/18/126","Pass","Pass","Pass","Pass","Pass","Pass","Pass","Pass","Clean","88 %"
"100299","1033","HB068130-2","2026-06-18 12:47:07","LAPTOP","DELL","LATITUDE 7420","LAPTOP","0A36","698L2F3","13.9""","3840x2160","CORE I7-1165G7 2.80 GHZ","2.80 GHz","i7 11th GEN","16 GB","512 GB","NVME SSD","MICRON 2300 NVME 512GB","21162E7588FD","","","2","INTEL TIGERLAKE GT2 [IRIS XE ] GRAPHICS","WINDOWS OEM","Windows 11 Pro SP2021 64 USA (5)","","Keyboard is not functional - keys were remapped with stickers as well ; 49% Battery Health ; minor scuff mark on bottom cabinet ","C","WholeS MM01 6/17/26","Pass","Pass","Pass","Fail (Fail keys: 14)","Pass","Pass","Fail","","Wholesale","49 %"`;

describe('summaryCsvImport aiken bridge test results', () => {
  it('maps test result columns and next step from Aiken export headers', () => {
    const { format, rows } = parseSummaryCsvImport(AIKEN_SAMPLE_CSV, 'HB068130');

    expect(format).toBe('aiken');
    expect(rows.length).toBe(3);

    const row13 = rows.find((row) => row.order_id === 'HB068130-13');
    expect(row13?.cmos_test_result).toBe('Pass');
    expect(row13?.speaker_test_result).toBe('Pass');
    expect(row13?.lcd_test_result).toBe('Pass');
    expect(row13?.keyboard_test_result).toBe('Pass (Fail keys: 3)');
    expect(row13?.battery_test_result).toBe('Fail');
    expect(row13?.webcam_test_result).toBe('Pass');
    expect(row13?.battery_health).toBe('92 %');
    expect(row13?.erasure_method_1).toBe('Zeros');
    expect(row13?.erasure_result_1).toBe('Erased');
    expect(row13?.data_wipe_enabled).toBe(true);

    expect(rows.find((row) => row.order_id === 'HB068130-7')?.next_step).toBe('Clean');
    expect(rows.find((row) => row.order_id === 'HB068130-2')?.next_step).toBe('Wholesale');
    expect(rows.find((row) => row.order_id === 'HB068130-2')?.battery_health).toBe('49 %');
  });
});
