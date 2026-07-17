import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import { CreateMessageDto } from './dto/create-message.dto';

@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post()
  sendMessage(@CurrentUser() user: User, @Body() dto: CreateMessageDto) {
    return this.messagesService.sendMessage(user.id, dto);
  }

  @Get('conversations')
  getConversations(@CurrentUser() user: User) {
    return this.messagesService.getConversations(user.id);
  }

  @Get('conversations/:businessId/:interlocutorId')
  getConversationHistory(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('interlocutorId', ParseUUIDPipe) interlocutorId: string,
  ) {
    return this.messagesService.getConversationHistory(
      user.id,
      businessId,
      interlocutorId,
    );
  }
}
