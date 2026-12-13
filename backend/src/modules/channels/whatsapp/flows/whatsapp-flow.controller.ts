import { Controller, Headers, HttpStatus, Logger, Post, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { Public } from '../../../../common/decorators/public.decorator';
import {
  FlowDecryptionError,
  FlowEncryptedRequestBody,
  WhatsAppFlowCryptoService,
} from './whatsapp-flow-crypto.service';
import { WhatsAppFlowService } from './whatsapp-flow.service';

@Public()
@Controller('whatsapp')
export class WhatsAppFlowController {
  private readonly logger = new Logger(WhatsAppFlowController.name);

  constructor(
    private readonly cryptoService: WhatsAppFlowCryptoService,
    private readonly flowService: WhatsAppFlowService,
  ) {}

  /**
   * Meta WhatsApp Flows Data Exchange Endpoint (`POST /api/v1/whatsapp/flow`).
   * Bypasses NestJS TransformInterceptor via `@Res()` to return raw encrypted Base64 `text/plain`.
   */
  @Post('flow')
  async handleFlowExchange(
    @Req() req: Request & { rawBody?: Buffer },
    @Res() res: Response,
    @Headers('x-hub-signature-256') signatureHeader: string | undefined,
  ) {
    const body = (req.body || {}) as FlowEncryptedRequestBody;
    const rawPayload = req.rawBody || (req.body ? Buffer.from(JSON.stringify(req.body), 'utf8') : undefined);
    const sigOk = this.cryptoService.verifySignature(rawPayload, signatureHeader);
    if (!sigOk) {
      this.logger.warn('[WhatsAppFlowController] Rejected Flow request with invalid X-Hub-Signature-256.');
      return res.status(432).send('Invalid signature');
    }

    let decrypted;
    try {
      decrypted = this.cryptoService.decryptRequest(body);
    } catch (err: any) {
      if (err instanceof FlowDecryptionError) {
        this.logger.warn(`[WhatsAppFlowController] Flow decryption error: ${err.message}`);
        // HTTP 421 signals Meta to refresh the business public key if rotated.
        return res.status(421).send('Failed to decrypt request');
      }
      this.logger.error(`[WhatsAppFlowController] Unexpected decrypt failure: ${err?.message || err}`);
      return res.status(HttpStatus.INTERNAL_SERVER_ERROR).send('Decryption error');
    }

    const responseObj = await this.flowService.handleDecryptedAction(decrypted.decryptedBody);
    const encryptedResponse = this.cryptoService.encryptResponse(
      responseObj,
      decrypted.aesKeyBuffer,
      decrypted.initialVectorBuffer,
    );

    return res.status(HttpStatus.OK).type('text/plain').send(encryptedResponse);
  }
}
