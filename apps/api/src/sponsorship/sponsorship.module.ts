import { Body, Controller, Get, Header, Headers, HttpCode, Module, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthModule } from '../auth/auth.module';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { SiteContentModule } from '../site-content/site-content.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SponsorshipService } from './sponsorship.service';

@Controller('sponsorship')
export class SponsorshipController {
  constructor(private readonly sponsorship: SponsorshipService) {}

  @Get('placements')
  @Header('Cache-Control','no-store')
  placements() {
    return this.sponsorship.placements();
  }
  @Get('me')
  @Header('Cache-Control','no-store')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.sponsorship.me(user.id);
  }
  @Post('checkout')
  @Header('Cache-Control','no-store')
  @UseGuards(JwtAuthGuard)
  checkout(@CurrentUser() user: AuthUser, @Body() body: unknown, @Req() req: Request) {
    return this.sponsorship.checkout(user.id, body, req.ip || req.socket.remoteAddress || '');
  }
  @Post('webhook')
  @Header('Cache-Control','no-store')
  @HttpCode(204)
  webhook(@Body() body: unknown, @Headers('x-iyz-signature-v3') signature: unknown) {
    return this.sponsorship.webhook(body, signature);
  }
  @Post('callback/:id')
  @Header('Cache-Control','no-store')
  async callback(@Param('id') id: string, @Body('token') token: unknown, @Res() response: Response) {
    response.redirect(303, await this.sponsorship.callback(id, token));
  }
}

@Module({ imports:[AuthModule,SiteContentModule], controllers:[SponsorshipController], providers:[SponsorshipService] })
export class SponsorshipModule {}
