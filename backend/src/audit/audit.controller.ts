import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { apiTags } from '../api-docs';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { BusinessUser } from '../auth/auth.types';
import { requestContext } from './request-context';
import { AuditService } from './audit.service';
import { AuditLogsQueryDto, LoginFailedDto, SessionEventDto } from './audit.dto';

const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const FAILED_LOGIN_PER_IP = 20;

@Controller('audit-logs')
@ApiTags(apiTags.administration)
export class AuditController {
  // The failed-login report is unauthenticated, so it is throttled per IP to stop log flooding.
  private readonly failedLoginBuckets = new Map<string, { count: number; expires: number }>();

  constructor(private readonly audit: AuditService) {}

  @Get()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xem nhật ký hệ thống', description: 'Chỉ ADMIN. Đăng nhập, quản trị tài khoản, mật khẩu, phân quyền và các lần bị từ chối truy cập.' })
  @ApiOkResponse({ description: 'Trang nhật ký, mới nhất trước' })
  @ApiResponse({ status: 503, description: 'Chưa tạo bảng nhật ký hoặc database lỗi' })
  list(@Query() query: AuditLogsQueryDto) {
    return this.audit.list(query);
  }

  @Post('session')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF', 'VIEWER')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ghi nhận đăng nhập / đăng xuất', description: 'Frontend gọi ngay sau khi đăng nhập thành công và trước khi đăng xuất. Người thực hiện lấy từ JWT đã xác thực, không thể ghi thay người khác.' })
  @ApiNoContentResponse({ description: 'Đã ghi nhận' })
  async session(@Body() dto: SessionEventDto, @CurrentUser() user: BusinessUser) {
    await this.audit.recordSafely({ action: dto.event, actor: user, target: { type: 'ACCOUNT', id: String(user.user_id), label: user.username } });
  }

  @Post('login-failed')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ghi nhận đăng nhập thất bại', description: 'Không cần đăng nhập. Giới hạn 20 lần / 15 phút / IP. Luôn trả 204, không tiết lộ email có tồn tại hay không.' })
  @ApiNoContentResponse({ description: 'Đã nhận' })
  @ApiResponse({ status: 429, description: 'Quá nhiều báo cáo từ cùng IP' })
  async loginFailed(@Body() dto: LoginFailedDto) {
    const ip = requestContext.getStore()?.ip ?? 'unknown';
    const now = Date.now();
    for (const [key, bucket] of this.failedLoginBuckets) if (bucket.expires <= now) this.failedLoginBuckets.delete(key);
    const bucket = this.failedLoginBuckets.get(ip) ?? { count: 0, expires: now + FAILED_LOGIN_WINDOW_MS };
    if (bucket.count >= FAILED_LOGIN_PER_IP || (!this.failedLoginBuckets.has(ip) && this.failedLoginBuckets.size >= 5000)) {
      throw new HttpException('Quá nhiều lần đăng nhập thất bại. Thử lại sau.', HttpStatus.TOO_MANY_REQUESTS);
    }
    bucket.count += 1;
    this.failedLoginBuckets.set(ip, bucket);
    const account = await this.audit.accountByEmail(dto.email);
    await this.audit.recordSafely({
      action: 'LOGIN_FAILED', result: 'FAILURE', actor: null,
      target: { type: 'ACCOUNT', id: account?.user_id ?? null, label: account?.username ?? dto.email },
      details: { email: dto.email, known_account: !!account, attempt_from_ip_in_window: bucket.count, source: 'client_report' },
    });
  }
}
