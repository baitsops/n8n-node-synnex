import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  NodeOperationError,
  IDataObject,
} from 'n8n-workflow';

export class Synnex implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Synnex',
    name: 'synnex',
    icon: 'file:../Synnex.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: 'Interact with Synnex Cloud Billing API',
    defaults: {
      name: 'Synnex',
    },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [
      {
        name: 'synnexApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        options: [
          {
            name: 'List Invoices',
            value: 'listInvoices',
            description: 'List marketplace invoices by date range',
            action: 'List marketplace invoices',
          },
          {
            name: 'Download Recon File',
            value: 'downloadReconFile',
            description: 'Download summary recon CSV for an invoice',
            action: 'Download recon file for an invoice',
          },
        ],
        default: 'listInvoices',
      },
      {
        displayName: 'Start Invoice Date',
        name: 'startInvoiceDate',
        type: 'string',
        default: '={{ $now.format("yyyy-MM") + "-01" }}',
        displayOptions: {
          show: { operation: ['listInvoices'] },
        },
        description: 'Filter invoices from this date (YYYY-MM-DD). Defaults to first of this month.',
      },
      {
        displayName: 'End Invoice Date',
        name: 'endInvoiceDate',
        type: 'string',
        default: '',
        displayOptions: {
          show: { operation: ['listInvoices'] },
        },
        description: 'Filter invoices up to this date (YYYY-MM-DD). Leave empty for no end date.',
      },
      {
        displayName: 'Summary Number',
        name: 'summaryNumber',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: { operation: ['downloadReconFile'] },
        },
        description: 'The summaryNumber from a listed invoice',
      },
      {
        displayName: 'Integration Code',
        name: 'integrationCode',
        type: 'string',
        default: '',
        displayOptions: {
          show: { operation: ['downloadReconFile'] },
        },
        description: 'Used in the output filename prefix (e.g. "microsoftazure" -> Azure_, anything else -> CSP_). Leave empty to use raw summaryNumber.',
      },
      {
        displayName: 'Put Output File in Field',
        name: 'binaryPropertyName',
        type: 'string',
        default: 'data',
        required: true,
        displayOptions: {
          show: { operation: ['downloadReconFile'] },
        },
        description: 'Name of the binary property to store the CSV file in',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    const operation = this.getNodeParameter('operation', 0) as string;

    const credentials = await this.getCredentials('synnexApi');
    const apiKey = credentials.apiKey as string;
    const headers = { 'Ocp-Apim-Subscription-Key': apiKey };

    for (let i = 0; i < items.length; i++) {
      try {
        if (operation === 'listInvoices') {
          const startDate = this.getNodeParameter('startInvoiceDate', i) as string;
          const endDate = this.getNodeParameter('endInvoiceDate', i) as string;

          const qs: IDataObject = { startInvoiceDate: startDate };
          if (endDate) {
            qs.endInvoiceDate = endDate;
          }

          const response = await this.helpers.httpRequest({
            method: 'GET',
            url: 'https://partnerapi.synnex.com.au/cloud-billing/v1/marketplace/invoices',
            headers,
            qs,
          });

          const invoices = response.content as IDataObject[];
          if (!invoices || invoices.length === 0) {
            if (this.continueOnFail()) {
              returnData.push({ json: { message: 'No invoices found' } });
              continue;
            }
            throw new NodeOperationError(this.getNode(), 'No invoices found for the given date range');
          }

          for (const invoice of invoices) {
            returnData.push({ json: invoice });
          }
        } else if (operation === 'downloadReconFile') {
          const summaryNumber = this.getNodeParameter('summaryNumber', i) as string;
          const integrationCode = this.getNodeParameter('integrationCode', i) as string;
          const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;

          const response = await this.helpers.httpRequest({
            method: 'GET',
            url: `https://partnerapi.synnex.com.au/cloud-billing/v1/marketplace/invoices/summary/downloadSummaryReconFile/${summaryNumber}`,
            headers,
            encoding: 'arraybuffer',
            returnFullResponse: true,
          });

          const dataBuffer = response.body as Buffer;
          const fileName = integrationCode
            ? `${integrationCode === 'microsoftazure' ? 'Azure' : 'CSP'}_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_Recon.csv`
            : `${summaryNumber}_Recon.csv`;

          const newItem: INodeExecutionData = {
            json: { summaryNumber, integrationCode, fileName },
            binary: {
              [binaryPropertyName]: await this.helpers.prepareBinaryData(
                Buffer.isBuffer(dataBuffer) ? dataBuffer : Buffer.from(dataBuffer),
                fileName,
                'text/csv',
              ),
            },
          };

          returnData.push(newItem);
        }
      } catch (error) {
        if (this.continueOnFail()) {
          returnData.push({ json: { error: (error as Error).message } });
          continue;
        }
        throw new NodeOperationError(this.getNode(), error as Error);
      }
    }

    return [returnData];
  }
}
