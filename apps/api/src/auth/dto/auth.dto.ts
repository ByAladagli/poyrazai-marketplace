import { IsArray, IsEmail, IsEnum, IsOptional, IsString, MinLength, Matches } from 'class-validator';
import { UserRole } from '@marketplace/shared';

export class RegisterDto {
  @IsEmail({}, { message: 'Gecerli bir e-posta adresi giriniz.' })
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Parola en az 8 karakter olmalidir.' })
  password!: string;

  @IsString()
  @MinLength(2)
  firstName!: string;

  @IsString()
  @MinLength(2)
  lastName!: string;

  @IsString()
  @MinLength(3)
  @Matches(/^[a-zA-Z0-9_-]+$/, { message: 'Kullanici adi sadece harf, rakam, - ve _ icerebilir.' })
  username!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsArray()
  @IsEnum([UserRole.CUSTOMER, UserRole.FREELANCER, UserRole.COMPANY], { each: true })
  roles?: UserRole[];
}

export class LoginDto {
  @IsString()
  identifier!: string; // email veya username

  @IsString()
  password!: string;
}

export class RefreshTokenDto {
  @IsString()
  refreshToken!: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Gecerli bir e-posta adresi giriniz.' })
  email!: string;
}

export class ResetPasswordDto {
  @IsEmail()
  email!: string;

  @IsString()
  code!: string;

  @IsString()
  @MinLength(8, { message: 'Yeni parola en az 8 karakter olmalidir.' })
  newPassword!: string;
}

export class VerifyCodeDto {
  @IsString()
  code!: string;
}
