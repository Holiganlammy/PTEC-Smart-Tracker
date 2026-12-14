import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/** Body ของ POST /users/register (หน้าลงทะเบียน: ผู้รับเหมา หรือ สาขา) */
export class AddUserDto {
  /** LIFF ID Token จาก liff.getIDToken() — userId ของ LINE ได้จากการ verify token นี้เท่านั้น ไม่รับจาก client */
  @IsString()
  @IsNotEmpty()
  idToken: string;

  /** ช่องเดียว "ชื่อจริง / นามสกุล" — service จะตัดที่ช่องว่างแรก */
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName: string;

  @Matches(/^0\d{8,9}$/, {
    message: 'เบอร์โทรต้องเป็นตัวเลข 9-10 หลัก ขึ้นต้นด้วย 0',
  })
  phoneNumber: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  email?: string;

  /** ประเภทผู้สมัคร ไม่ส่ง = ผู้รับเหมา */
  @IsOptional()
  @IsIn(['contractor', 'branch'])
  userType?: 'contractor' | 'branch';

  /** ผู้รับเหมา: รหัสบริษัท (vender_code) จาก dropdown */
  @ValidateIf((o: AddUserDto) => o.userType !== 'branch')
  @IsString()
  @IsNotEmpty({ message: 'กรุณาเลือกบริษัทผู้รับเหมา' })
  @MaxLength(100)
  venderCode?: string;

  /** สาขา: รหัสสาขาจาก dropdown */
  @ValidateIf((o: AddUserDto) => o.userType === 'branch')
  @IsString()
  @IsNotEmpty({ message: 'กรุณาเลือกสาขา' })
  @MaxLength(20)
  branchCode?: string;
}
