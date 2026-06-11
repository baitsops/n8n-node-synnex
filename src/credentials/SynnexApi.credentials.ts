import {
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

export class SynnexApi implements ICredentialType {
  name = 'synnexApi';
  displayName = 'Synnex Cloud Billing API';
  documentationUrl = 'https://partnerapi.synnex.com.au/swagger';
  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      description: 'Your Synnex Australia Ocp-Apim-Subscription-Key',
    },
  ];
}
