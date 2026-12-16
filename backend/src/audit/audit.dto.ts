import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsISO8601, IsNotEmpty, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const queryInteger = ({ value }: { value: unknown }) => typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value;
const supplied = (_: unknown, value: unknown) => value !== undefined && value !== '';

export class AuditLogsQueryDto {
  @ApiPropertyOptional({ default: 1 }) @Transform(queryInteger) @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER)
  page = 1;

  @ApiPropertyOptional({ default: 20, maximum: 100 }) @Transform(queryInteger) @IsInt() @Min(1) @Max(100)
  limit = 20;

  @ApiPropertyOptional({ description: 'Một hoặc nhiều hành động, phân tách bằng dấu phẩy. VD: LOGIN,LOGIN_FAILED' })
  @ValidateIf(supplied) @Transform(trim) @IsString() @MaxLength(400) @Matches(/^[A-Z_]{3,40}(,[A-Z_]{3,40}){0,19}$/)
  action?: string;

  @ApiPropertyOptional({ enum: ['SUCCESS', 'FAILURE', 'DENIED'] })
  @ValidateIf(supplied) @IsIn(['SUCCESS', 'FAILURE', 'DENIED'])
  result?: 'SUCCESS' | 'FAILURE' | 'DENIED';

  @ApiPropertyOptional({ description: 'ID người thực hiện' })
  @ValidateIf(supplied) @Matches(/^[1-9][0-9]{0,18}$/)
  actorId?: string;

  @ApiPropertyOptional({ description: 'ID tài khoản bị tác động' })
  @ValidateIf(supplied) @Matches(/^[1-9][0-9]{0,18}$/)
  targetId?: string;

  @ApiPropertyOptional({ description: 'Tìm theo tên người thực hiện, đối tượng hoặc IP' })
  @ValidateIf(supplied) @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(100) @Matches(/^[^\0]+$/u)
  q?: string;

  @ApiPropertyOptional({ format: 'date-time' }) @ValidateIf(supplied) @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' }) @ValidateIf(supplied) @IsISO8601({ strict: true })
  to?: string;
}

export class SessionEventDto {
  @ApiProperty({ enum: ['LOGIN', 'LOGOUT'] }) @IsIn(['LOGIN', 'LOGOUT'])
  event!: 'LOGIN' | 'LOGOUT';
}

export class LoginFailedDto {
  @ApiProperty({ example: 'staff@example.com', maxLength: 254 })
  @Transform(trim) @IsString() @MaxLength(254) @IsEmail()
  email!: string;
}
