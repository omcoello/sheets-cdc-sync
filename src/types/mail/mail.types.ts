/** What the example notice has to say. */
export interface ExampleNotice {
    /** The example the notice is about. */
    exampleUuid: string;
    /** Its name, as the recipient knows it. */
    exampleName: string;
    /** When it was processed. */
    processedAt: Date;
}
