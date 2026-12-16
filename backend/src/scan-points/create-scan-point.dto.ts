import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const trimString = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;

export class CreateScanPointDto {
  @ApiProperty({ example: 'SCAN-03', maxLength: 20, description: 'Chữ, số, dấu gạch ngang, gạch dưới hoặc dấu chấm; bắt đầu bằng chữ hoặc số. Không phân biệt hoa thường khi kiểm tra trùng.' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/)
  scan_point_id!: string;

  @ApiProperty({ example: 'Quầy quét số 3', maxLength: 100 })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[^\0]+$/u)
  point_name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
