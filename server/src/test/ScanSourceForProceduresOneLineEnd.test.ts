import * as assert from 'assert';
import { scanSourceForProcedures } from '../utils/StructureDeclarationIndexer';

/**
 * A structure inside a CLASS can open and close on its own line with END as well as with a
 * period: `Inner GROUP(PointType) END`. scanSourceForProcedures counted only the period
 * form, so the GROUP stayed on its structure stack, the CLASS's own END popped the GROUP
 * instead, the CLASS stayed open to the end of the file, and every procedure after it was
 * read as a member prototype and dropped from the procedure index.
 */
suite('scanSourceForProcedures: a structure closed by END on its own line', () => {

    function names(src: string[]): Set<string> {
        return new Set(scanSourceForProcedures(src.join('\n'), 'C:\\x\\holder.clw').map(p => p.name));
    }

    const after = [
        '',
        'Helper              PROCEDURE(LONG pValue)',
        '  CODE',
        '  RETURN',
        '',
        'Holder.Run          PROCEDURE()',
        '  CODE',
        '  RETURN'
    ];

    test('procedures after the class are indexed', () => {
        const found = names([
            'Holder              CLASS,TYPE',
            'Inner                 GROUP(PointType) END',
            'Run                   PROCEDURE()',
            '                    END',
            ...after
        ]);
        assert.ok(found.has('Helper'), 'global procedure after the class');
        assert.ok(found.has('Holder.Run'), 'method implementation after the class');
    });

    test('members after the one-line structure are still inside the class', () => {
        const found = names([
            'Holder              CLASS,TYPE',
            'Inner                 GROUP(PointType) END',
            'Run                   PROCEDURE()',
            'Stop                  PROCEDURE()',
            '                    END',
            ...after
        ]);
        assert.ok(!found.has('Run'), 'Run is a member prototype, not a global procedure');
        assert.ok(!found.has('Stop'), 'Stop is a member prototype, not a global procedure');
        assert.ok(found.has('Helper'), 'global procedure after the class');
    });

    test('lower-case end, extra attributes, QUEUE, semicolon, no space, several in a row', () => {
        const found = names([
            'Holder              CLASS,TYPE',
            'Inner                 GROUP(PointType),PRE(Inn) end',
            'Items                 QUEUE(ItemType) END',
            'Origin                GROUP(PointType);END',
            'Corner                GROUP(PointType)END',
            'Run                   PROCEDURE()',
            '                    END',
            ...after
        ]);
        assert.ok(found.has('Helper'), 'global procedure after the class');
        assert.ok(found.has('Holder.Run'), 'method implementation after the class');
        assert.ok(!found.has('Run'), 'Run is a member prototype');
    });

    test('a one-line structure in a class body indented with a tab', () => {
        const found = names([
            'Holder\tCLASS,TYPE',
            '\tInner\tGROUP(PointType)\tEND',
            'Run\tPROCEDURE()',
            '\tEND',
            ...after
        ]);
        assert.ok(found.has('Helper'), 'global procedure after the class');
        assert.ok(found.has('Holder.Run'), 'method implementation after the class');
    });

    test('END and a period inside a string do not close a structure', () => {
        // A multi-line GROUP whose NAME ends in END or a period: still open after its header,
        // so the field line is not mistaken for a class member and the GROUP's END closes it.
        const found = names([
            'Holder              CLASS,TYPE',
            "Inner                 GROUP,NAME('END')",
            'X                       LONG',
            '                      END',
            "Outer                 GROUP,NAME('x.')",
            'Y                       LONG',
            '                      END',
            'Run                   PROCEDURE()',
            '                    END',
            ...after
        ]);
        assert.ok(!found.has('Run'), 'Run is still inside the class: the GROUPs did not close it early');
        assert.ok(found.has('Helper'), 'global procedure after the class');
        assert.ok(found.has('Holder.Run'), 'method implementation after the class');
    });

    test("a one-line structure with NAME('END') closes once, not twice", () => {
        const found = names([
            'Holder              CLASS,TYPE',
            "Inner                 GROUP(PointType),NAME('END') END",
            'Run                   PROCEDURE()',
            '                    END',
            ...after
        ]);
        assert.ok(!found.has('Run'), 'Run is still inside the class');
        assert.ok(found.has('Helper'), 'global procedure after the class');
    });

    test('a one-line CLASS or INTERFACE at the top level', () => {
        // No nesting needed: the class itself stayed open, so every later procedure dropped.
        const found = names([
            'Holder              CLASS(Base),TYPE END',
            'IRunner             INTERFACE END',
            ...after
        ]);
        assert.ok(found.has('Helper'), 'global procedure after the class');
        assert.ok(found.has('Holder.Run'), 'method implementation after the class');
    });

    test('a label ending in END is not a close', () => {
        // `\bEND` needs a word boundary: a structure named Backend opened on a member line
        // must stay open until its own END.
        const found = names([
            'Holder              CLASS,TYPE',
            'Backend               GROUP',
            'X                       LONG',
            '                      END',
            'Run                   PROCEDURE()',
            '                    END',
            ...after
        ]);
        assert.ok(!found.has('Run'), 'Run is still inside the class');
        assert.ok(found.has('Helper'), 'global procedure after the class');
    });
});
